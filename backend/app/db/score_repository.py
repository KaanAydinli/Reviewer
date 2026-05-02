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


def get_reviewer_assignments(lab_id: str, user_id: str):
    """Get all reviewer assignments for a user in a specific lab"""
    # First get all papers in the lab
    papers_result = db_call(
        lambda: supabase.table("papers")
        .select("id")
        .eq("lab_id", lab_id)
        .execute()
    )
    paper_ids = [p["id"] for p in papers_result.data] if papers_result.data else []
    
    if not paper_ids:
        return {"data": []}
    
    # Now get all assignments for this user in these papers
    return db_call(
        lambda: supabase.table("paper_reviewers")
        .select("id, paper_id, user_id, status, deadline, assigned_at, completed_at")
        .eq("user_id", user_id)
        .in_("paper_id", paper_ids)
        .execute()
    )
