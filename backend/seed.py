from datetime import date, timedelta
from database import get_connection, init_db


def iso_plus(days: int) -> str:
    return (date.today() + timedelta(days=days)).isoformat()


def seed_data():
    init_db()
    conn = get_connection()
    cursor = conn.cursor()

    # Prevent duplicate rows if you run seed.py more than once
    existing = cursor.execute("SELECT COUNT(*) AS cnt FROM users").fetchone()["cnt"]
    if existing > 0:
        print(f"Database already has {existing} user(s). Skipping seed.")
        conn.close()
        return

    # 1. Riya — high card utilisation (72%), due soon, 4 recent enquiries
    cursor.execute(
        "INSERT INTO users (name, salary_day, enquiries_6m) VALUES (?, ?, ?)",
        ("Riya", 1, 4),
    )
    riya_id = cursor.lastrowid
    cursor.execute(
        """
        INSERT INTO accounts
            (user_id, type, credit_limit, balance, emi, due_date, statement_date, overdue_amount)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (riya_id, "credit_card", 100000, 72000, 0, iso_plus(5), iso_plus(12), 0),
    )

    # 2. Arjun — missed payment + old unresolved dummy dispute (> 30 days)
    cursor.execute(
        "INSERT INTO users (name, salary_day, enquiries_6m) VALUES (?, ?, ?)",
        ("Arjun", 5, 1),
    )
    arjun_id = cursor.lastrowid
    cursor.execute(
        """
        INSERT INTO accounts
            (user_id, type, credit_limit, balance, emi, due_date, statement_date, overdue_amount)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (arjun_id, "loan", 0, 180000, 8500, iso_plus(4), None, 8500),
    )
    arjun_loan_id = cursor.lastrowid
    cursor.execute(
        """
        INSERT INTO disputes
            (user_id, account_id, issue, reference_no, filed_on, status)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            arjun_id,
            arjun_loan_id,
            "Paid EMI shown as late in sample report",
            "DEMO-DISP-4021",
            iso_plus(-36),
            "open",
        ),
    )

    # 3. Meera — no credit history (no accounts)
    cursor.execute(
        "INSERT INTO users (name, salary_day, enquiries_6m) VALUES (?, ?, ?)",
        ("Meera", 10, 0),
    )

    conn.commit()
    conn.close()
    print("Seeded 3 demo users: Riya, Arjun, Meera.")


if __name__ == "__main__":
    seed_data()