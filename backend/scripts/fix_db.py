import psycopg2
import os
from dotenv import load_dotenv

# Load env from parent dir
dotenv_path = os.path.join(os.path.dirname(__file__), '..', '.env')
load_dotenv(dotenv_path)

db_url = os.getenv("SUPABASE_DB_URL")

def fix_db():
    if not db_url:
        print("SUPABASE_DB_URL not found in .env")
        return

    try:
        conn = psycopg2.connect(db_url)
        cur = conn.cursor()
        
        print("Creating host_candidates table...")
        cur.execute("""
            CREATE TABLE IF NOT EXISTS host_candidates (
                user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                created_at TIMESTAMPTZ DEFAULT NOW()
            );
        """)
        
        conn.commit()
        cur.close()
        conn.close()
        print("Database fix applied successfully.")
    except Exception as e:
        print(f"Error connecting to database: {e}")

if __name__ == "__main__":
    fix_db()
