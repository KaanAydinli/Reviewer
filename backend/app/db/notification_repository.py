from app.db.db import supabase, db_call


def insert_notification(user_id: str, type: str, message: str):
    return db_call(lambda: supabase.table("notifications").insert({
        "user_id": user_id,
        "type": type,
        "message": message
    }).execute())


def get_notifications(user_id: str):
    return db_call(
        lambda: supabase.table("notifications")
        .select("*")
        .eq("user_id", user_id)
        .order("created_at", desc=True)
        .execute()
    )


def mark_notification_read(notification_id: str):
    db_call(lambda: supabase.table("notifications").update({"is_read": True}).eq("id", notification_id).execute())

    return db_call(
        lambda: supabase.table("notifications")
        .select("id, is_read")
        .eq("id", notification_id)
        .limit(1)
        .execute()
    )


def mark_notification_important(notification_id: str, is_important: bool):
    db_call(lambda: supabase.table("notifications").update({"is_important": is_important}).eq("id", notification_id).execute())

    return db_call(
        lambda: supabase.table("notifications")
        .select("id, is_important")
        .eq("id", notification_id)
        .limit(1)
        .execute()
    )


def delete_notification(notification_id: str):
    return db_call(
        lambda: supabase.table("notifications")
        .delete()
        .eq("id", notification_id)
        .execute()
    )


def delete_all_notifications_for_user(user_id: str):
    return db_call(
        lambda: supabase.table("notifications")
        .delete()
        .eq("user_id", user_id)
        .execute()
    )
