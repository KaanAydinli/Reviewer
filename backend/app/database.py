import sqlite3
import os
from datetime import datetime

DB_PATH = os.environ.get("DB_PATH", os.path.join(os.path.dirname(__file__), "app.db"))

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Users table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        display_name TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
    """)
    
    # Labs table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS lab_management_labs (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        definition TEXT,
        host_id TEXT NOT NULL,
        host_display_name TEXT,
        invite_code TEXT UNIQUE NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (host_id) REFERENCES users (id)
    )
    """)
    
    # Memberships table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS memberships (
        user_id TEXT NOT NULL,
        lab_id TEXT NOT NULL,
        display_name TEXT,
        joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, lab_id),
        FOREIGN KEY (user_id) REFERENCES users (id),
        FOREIGN KEY (lab_id) REFERENCES lab_management_labs (id)
    )
    """)
    
    # Scores table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS scores (
        id TEXT PRIMARY KEY,
        lab_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL,
        points INTEGER NOT NULL,
        reason TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (lab_id) REFERENCES lab_management_labs (id),
        FOREIGN KEY (user_id) REFERENCES users (id)
    )
    """)
    
    conn.commit()
    conn.close()
