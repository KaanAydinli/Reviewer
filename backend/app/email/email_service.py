import smtplib
import os
import sys
from email.mime.text import MIMEText
from dotenv import load_dotenv
from app.db.email_repository import insert_email

# .env dosyasını yükle
load_dotenv()

EMAIL_USER = os.getenv("EMAIL_USER")
EMAIL_PASS = os.getenv("EMAIL_PASS")
DEBUG = os.getenv("DEBUG", "false").lower() == "true"


def send_email(to: str, subject: str, message: str):
    msg = MIMEText(message)
    msg["Subject"] = subject
    msg["From"] = EMAIL_USER
    msg["To"] = to

    status = "sent"
    error = None

    # In development mode or if credentials are not set, just log the email
    if DEBUG or not EMAIL_USER or not EMAIL_PASS or EMAIL_USER == "mock@example.com":
        print(f"[EMAIL-LOG] To: {to}", file=sys.stderr, flush=True)
        print(f"[EMAIL-LOG] Subject: {subject}", file=sys.stderr, flush=True)
        print(f"[EMAIL-LOG] Message: {message}", file=sys.stderr, flush=True)
        print(f"[EMAIL-LOG] ---", file=sys.stderr, flush=True)
    else:
        try:
            with smtplib.SMTP_SSL("smtp.gmail.com", 465) as smtp:
                smtp.login(EMAIL_USER, EMAIL_PASS)
                smtp.sendmail(EMAIL_USER, to, msg.as_string())

            print(f"Email sent successfully to {to}", file=sys.stderr, flush=True)

        except Exception as e:
            print(f"Email sending failed: {e!r}", file=sys.stderr, flush=True)
            status = "failed"
            error = str(e)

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