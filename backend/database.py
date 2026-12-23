import sqlite3
from pathlib import Path

# Database file sits right inside backend/duenetra.db
DB_PATH = Path(__file__).parent / "duenetra.db"


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    # Lets us access columns by name (row["name"]) instead of index (row[1])
    conn.row_factory = sqlite3.Row
    # Turns on foreign key checks (like MySQL)
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            salary_day INTEGER DEFAULT 1,
            enquiries_6m INTEGER DEFAULT 0
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS accounts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            type TEXT NOT NULL,              -- 'credit_card' or 'loan'
            credit_limit REAL DEFAULT 0,
            balance REAL DEFAULT 0,
            emi REAL DEFAULT 0,
            due_date TEXT,                   -- e.g. '2026-12-28'
            statement_date TEXT,             -- e.g. '2026-12-25'
            overdue_amount REAL DEFAULT 0,
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS actions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            reason TEXT NOT NULL,
            priority TEXT NOT NULL,          -- 'High', 'Medium', 'Low'
            due_date TEXT,
            status TEXT DEFAULT 'pending',   -- 'pending' or 'done'
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS disputes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            account_id INTEGER,
            issue TEXT NOT NULL,
            reference_no TEXT,
            filed_on TEXT NOT NULL,          -- e.g. '2026-11-15'
            status TEXT DEFAULT 'open',      -- 'open' or 'resolved'
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
            FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE SET NULL
        )
    """)

    conn.commit()
    conn.close()


if __name__ == "__main__":
    init_db()
    conn = get_connection()
    tables = [
        row["name"]
        for row in conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
        )
    ]
    conn.close()
    print("Database ready:", DB_PATH)
    print("Tables created:", tables)