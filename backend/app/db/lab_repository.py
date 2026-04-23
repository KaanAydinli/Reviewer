from app.db.db import supabase


LAB_TABLE = "lab_management_labs"
MEMBERSHIP_TABLE = "lab_management_memberships"


def get_lab_by_id(lab_id: str):
    return supabase.table(LAB_TABLE).select("*").eq("id", lab_id).limit(1).execute()


def get_lab_by_invite_code(invite_code: str):
    return (
        supabase.table(LAB_TABLE)
        .select("*")
        .eq("invite_code", invite_code)
        .limit(1)
        .execute()
    )


def get_lab_by_name_case_insensitive(name: str):
    # PostgreSQL ILIKE provides case-insensitive exact matching when no wildcards are used.
    return supabase.table(LAB_TABLE).select("*").ilike("name", name).limit(1).execute()


def get_lab_by_host_id(host_id: str):
    return supabase.table(LAB_TABLE).select("*").eq("host_id", host_id).limit(1).execute()


def insert_lab(payload: dict):
    return supabase.table(LAB_TABLE).insert(payload).execute()


def update_lab(lab_id: str, updates: dict):
    return supabase.table(LAB_TABLE).update(updates).eq("id", lab_id).execute()


def delete_lab(lab_id: str):
    return supabase.table(LAB_TABLE).delete().eq("id", lab_id).execute()


def list_memberships_by_user(user_id: str):
    return (
        supabase.table(MEMBERSHIP_TABLE)
        .select("*")
        .eq("user_id", user_id)
        .order("joined_at")
        .execute()
    )


def list_memberships_by_lab(lab_id: str):
    return (
        supabase.table(MEMBERSHIP_TABLE)
        .select("*")
        .eq("lab_id", lab_id)
        .order("joined_at")
        .execute()
    )


def get_membership(user_id: str, lab_id: str):
    return (
        supabase.table(MEMBERSHIP_TABLE)
        .select("*")
        .eq("user_id", user_id)
        .eq("lab_id", lab_id)
        .limit(1)
        .execute()
    )


def insert_membership(payload: dict):
    return supabase.table(MEMBERSHIP_TABLE).insert(payload).execute()


def delete_membership(user_id: str, lab_id: str):
    return (
        supabase.table(MEMBERSHIP_TABLE)
        .delete()
        .eq("user_id", user_id)
        .eq("lab_id", lab_id)
        .execute()
    )


def delete_memberships_by_lab(lab_id: str):
    return supabase.table(MEMBERSHIP_TABLE).delete().eq("lab_id", lab_id).execute()
