import smtplib
import socket
import os
import sys
import time
from email.mime.text import MIMEText
from dotenv import load_dotenv
from app.db.email_repository import insert_email

load_dotenv()

EMAIL_USER = os.getenv("EMAIL_USER")
EMAIL_PASS = os.getenv("EMAIL_PASS")

SMTP_HOST = "smtp.gmail.com"
SMTP_PORT = 465
SMTP_TIMEOUT_SECONDS = 10
MAX_ATTEMPTS = 3
RETRY_BACKOFF_SECONDS = 2

# Diagnostic logging
if not EMAIL_USER or not EMAIL_PASS:
    print(
        f"WARNING: Email credentials not fully configured. "
        f"EMAIL_USER={'SET' if EMAIL_USER else 'MISSING'}, "
        f"EMAIL_PASS={'SET' if EMAIL_PASS else 'MISSING'}",
        file=sys.stderr,
        flush=True,
    )


class _IPv4SMTPSSL(smtplib.SMTP_SSL):
    """SMTP_SSL that connects over IPv4 only.

    Why: Railway egress has no IPv6 route, so getaddrinfo returning a v6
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


def send_email(to: str, subject: str, message: str):
    # Sanity check: if credentials are missing, fail fast
    if not EMAIL_USER or not EMAIL_PASS:
        error_msg = f"Email credentials missing: USER={'OK' if EMAIL_USER else 'MISSING'}, PASS={'OK' if EMAIL_PASS else 'MISSING'}"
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
            _send_once(to, subject, msg_str)
            print(f"Email sent successfully to {to} (attempt {attempt})", file=sys.stderr, flush=True)
            last_exc = None
            break
        except (smtplib.SMTPAuthenticationError, smtplib.SMTPRecipientsRefused) as e:
            last_exc = e
            print(f"Email sending failed (no retry): {e!r}", file=sys.stderr, flush=True)
            break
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