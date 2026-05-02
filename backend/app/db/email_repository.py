from app.db.db import supabase, db_call


def insert_email(to_email: str, subject: str, message: str, status: str, error: str | None):
    return db_call(lambda: supabase.table("emails").insert({
        "to_email": to_email,
        "subject": subject,
        "message": message,
        "status": status,
        "error": error
    }).execute())
