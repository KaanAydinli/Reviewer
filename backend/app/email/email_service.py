import smtplib
import os
from email.mime.text import MIMEText
from dotenv import load_dotenv
from app.db.email_repository import insert_email

# .env dosyasını yükle
load_dotenv()

EMAIL_USER = os.getenv("EMAIL_USER")
EMAIL_PASS = os.getenv("EMAIL_PASS")


def send_email(to: str, subject: str, message: str):
    msg = MIMEText(message)
    msg["Subject"] = subject
    msg["From"] = EMAIL_USER
    msg["To"] = to

    status = "sent"
    error = None

    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465) as smtp:
            smtp.login(EMAIL_USER, EMAIL_PASS)
            smtp.sendmail(EMAIL_USER, to, msg.as_string())

        print("Email sent successfully")

    except Exception as e:
        print("Email sending failed:", e)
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
        print("Email log insert failed:", e)

    return status