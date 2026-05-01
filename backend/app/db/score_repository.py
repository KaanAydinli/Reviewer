from app.db.db import supabase, db_call


def insert_score(lab_id: str, user_id: str, role: str, points: int, reason: str):
    return db_call(
        lambda: supabase.table("scores")
        .insert(
            {
                "lab_id": lab_id,
                "user_id": user_id,
                "role": role,
                "points": points,
                "reason": reason,
            }
        )
        .execute()
    )


def list_scores_by_lab(lab_id: str):
    return db_call(lambda: supabase.table("scores").select("*").eq("lab_id", lab_id).execute())


def list_scores_by_user(user_id: str):
    return db_call(lambda: supabase.table("scores").select("*").eq("user_id", user_id).execute())


def list_scores_by_lab_user(lab_id: str, user_id: str):
    return db_call(
        lambda: supabase.table("scores")
        .select("*")
        .eq("lab_id", lab_id)
        .eq("user_id", user_id)
        .execute()
    )


def list_recent_scores_by_lab(lab_id: str, limit: int = 100):
    return db_call(
        lambda: supabase.table("scores")
        .select("*")
        .eq("lab_id", lab_id)
        .order("created_at", desc=True)
        .limit(limit)
        .execute()
    )

def delete_scores_by_lab(lab_id: str):
    return db_call(lambda: supabase.table("scores").delete().eq("lab_id", lab_id).execute())
