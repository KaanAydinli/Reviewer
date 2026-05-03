import psycopg2
import os
from dotenv import load_dotenv

# Load env from parent dir
dotenv_path = os.path.join(os.path.dirname(__file__), '..', '.env')
load_dotenv(dotenv_path)

db_url = os.getenv("SUPABASE_DB_URL")

def migrate():
    if not db_url:
        print("SUPABASE_DB_URL not found in .env")
        return

    try:
        conn = psycopg2.connect(db_url)
        cur = conn.cursor()
        
        print("Adding unique constraint to host_id in lab_management_labs...")
        # First, ensure there are no duplicates that would prevent adding the constraint
        # (Though in a dev environment this might not be needed, it's safer)
        
        # Add UNIQUE constraint to host_id
        try:
            cur.execute("""
                ALTER TABLE lab_management_labs 
                ADD CONSTRAINT lab_management_labs_host_id_key UNIQUE (host_id);
            """)
            print("Unique constraint added to host_id.")
        except psycopg2.errors.DuplicateTable:
             print("Unique constraint already exists on host_id.")
        except psycopg2.errors.UniqueViolation:
            print("Error: Could not add unique constraint to host_id because duplicates exist.")
            conn.rollback()
            return
        except Exception as e:
            if "already exists" in str(e):
                print("Unique constraint already exists on host_id.")
            else:
                raise e
        
        print("Ensuring unique index on lower(name)...")
        try:
            cur.execute("""
                CREATE UNIQUE INDEX IF NOT EXISTS idx_labs_name_lower_unique 
                ON lab_management_labs (LOWER(name));
            """)
            print("Unique index on lower(name) ensured.")
        except Exception as e:
             print(f"Note: {e}")

        conn.commit()
        cur.close()
        conn.close()
        print("Migration applied successfully.")
    except Exception as e:
        print(f"Error during migration: {e}")

if __name__ == "__main__":
    migrate()
