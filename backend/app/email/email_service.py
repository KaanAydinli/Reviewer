import os
import smtplib
import socket
import sys
import time
from email.mime.text import MIMEText

import requests
from dotenv import load_dotenv

from app.db.email_repository import insert_email

load_dotenv()

EMAIL_PROVIDER = os.getenv("EMAIL_PROVIDER", "smtp").strip().lower()
EMAIL_USER = os.getenv("EMAIL_USER")
EMAIL_PASS = os.getenv("EMAIL_PASS")
RESEND_API_KEY = os.getenv("RESEND_API_KEY")
RESEND_FROM_EMAIL = os.getenv("RESEND_FROM_EMAIL", EMAIL_USER or "onboarding@resend.dev")

SMTP_HOST = "smtp.gmail.com"
SMTP_PORT = 465
SMTP_TIMEOUT_SECONDS = 10
RESEND_TIMEOUT_SECONDS = 10
MAX_ATTEMPTS = 3
RETRY_BACKOFF_SECONDS = 2

# Diagnostic logging
if EMAIL_PROVIDER not in {"smtp", "resend"}:
    print(f"WARNING: Unknown EMAIL_PROVIDER={EMAIL_PROVIDER!r}; defaulting to smtp", file=sys.stderr, flush=True)
    EMAIL_PROVIDER = "smtp"

if EMAIL_PROVIDER == "smtp" and (not EMAIL_USER or not EMAIL_PASS):
    print(
        f"WARNING: SMTP credentials not fully configured. "
        f"EMAIL_USER={'SET' if EMAIL_USER else 'MISSING'}, "
        f"EMAIL_PASS={'SET' if EMAIL_PASS else 'MISSING'}",
        file=sys.stderr,
        flush=True,
    )

if EMAIL_PROVIDER == "resend" and not RESEND_API_KEY:
    print(
        f"WARNING: Resend provider selected but RESEND_API_KEY is missing. RESEND_FROM_EMAIL={RESEND_FROM_EMAIL}",
        file=sys.stderr,
        flush=True,
    )


class _IPv4SMTPSSL(smtplib.SMTP_SSL):
    """SMTP_SSL that connects over IPv4 only.

    Why: some hosts have no IPv6 egress route, so getaddrinfo returning a v6
    address first causes ENETUNREACH ("Network is unreachable").
    """

    def _get_socket(self, host, port, timeout):
        ipv4 = socket.getaddrinfo(host, None, socket.AF_INET, socket.SOCK_STREAM)[0][4][0]
        sock = socket.create_connection((ipv4, port), timeout=timeout)
        return self.context.wrap_socket(sock, server_hostname=host)


def _send_once(to: str, subject: str, msg_str: str) -> None:
    with _IPv4SMTPSSL(SMTP_HOST, SMTP_PORT, timeout=SMTP_TIMEOUT_SECONDS) as smtp:
        smtp.login(EMAIL_USER, EMAIL_PASS)
        smtp.sendmail(EMAIL_USER, to, msg_str)


def _send_via_resend(to: str, subject: str, message: str) -> None:
    if not RESEND_API_KEY:
        raise RuntimeError("RESEND_API_KEY is not configured")

    response = requests.post(
        "https://api.resend.com/emails",
        headers={
            "Authorization": f"Bearer {RESEND_API_KEY}",
            "Content-Type": "application/json",
        },
        json={
            "from": RESEND_FROM_EMAIL,
            "to": [to],
            "subject": subject,
            "text": message,
        },
        timeout=RESEND_TIMEOUT_SECONDS,
    )

    if response.status_code >= 400:
        raise RuntimeError(f"Resend API error {response.status_code}: {response.text}")


def send_email(to: str, subject: str, message: str):
    # Sanity check: if SMTP credentials are missing, fail fast in SMTP mode
    if EMAIL_PROVIDER == "smtp" and (not EMAIL_USER or not EMAIL_PASS):
        error_msg = (
            f"Email credentials missing: USER={'OK' if EMAIL_USER else 'MISSING'}, "
            f"PASS={'OK' if EMAIL_PASS else 'MISSING'}"
        )
        print(f"Email send failed (no credentials): {error_msg}", file=sys.stderr, flush=True)
        try:
            insert_email(
                to_email=to,
                subject=subject,
                message=message,
                status="failed",
                error=error_msg,
            )
        except Exception as e:
            print("Email log insert failed:", e, file=sys.stderr, flush=True)
        return "failed"
    
    msg_str = None
    if EMAIL_PROVIDER == "smtp":
        msg = MIMEText(message)
        msg["Subject"] = subject
        msg["From"] = EMAIL_USER
        msg["To"] = to
        msg_str = msg.as_string()

    status = "sent"
    error = None
    last_exc = None

    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            if EMAIL_PROVIDER == "resend":
                _send_via_resend(to, subject, message)
            else:
                _send_once(to, subject, msg_str)
            print(f"Email sent successfully to {to} (attempt {attempt})", file=sys.stderr, flush=True)
            last_exc = None
            break
        except (smtplib.SMTPAuthenticationError, smtplib.SMTPRecipientsRefused) as e:
            last_exc = e
            print(f"Email sending failed (no retry): {e!r}", file=sys.stderr, flush=True)
            break
        except requests.RequestException as e:
            last_exc = e
            print(
                f"Email attempt {attempt}/{MAX_ATTEMPTS} failed for {to}: {e!r}",
                file=sys.stderr,
                flush=True,
            )
            if attempt < MAX_ATTEMPTS:
                time.sleep(RETRY_BACKOFF_SECONDS * attempt)
        except Exception as e:
            last_exc = e
            print(
                f"Email attempt {attempt}/{MAX_ATTEMPTS} failed for {to}: {e!r}",
                file=sys.stderr,
                flush=True,
            )
            if attempt < MAX_ATTEMPTS:
                time.sleep(RETRY_BACKOFF_SECONDS * attempt)

    if last_exc is not None:
        status = "failed"
        error = str(last_exc)

    try:
        insert_email(
            to_email=to,
            subject=subject,
            message=message,
            status=status,
            error=error,
        )
    except Exception as e:
        print("Email log insert failed:", e, file=sys.stderr, flush=True)

    return status