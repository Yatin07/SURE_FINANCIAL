import re
from datetime import date
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from database import get_connection, init_db
from rules import diagnose_user
from seed import seed_data

app = FastAPI(title="Duenetra API", version="1.0.0")

# Allow local Vite dev server and deployed Vercel frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    init_db()
    seed_data()


# ---------- Request Models (Validation) ----------

class UserCreate(BaseModel):
    name: str
    salary_day: int = Field(default=1, ge=1, le=31)
    enquiries_6m: int = Field(default=0, ge=0)

    @field_validator("name")
    @classmethod
    def name_not_empty(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Name cannot be empty")
        return cleaned


class AccountCreate(BaseModel):
    user_id: int
    type: Literal["credit_card", "loan"]
    credit_limit: float = Field(default=0, ge=0)
    balance: float = Field(default=0, ge=0)
    emi: float = Field(default=0, ge=0)
    due_date: Optional[str] = None
    statement_date: Optional[str] = None
    overdue_amount: float = Field(default=0, ge=0)


class AccountUpdate(BaseModel):
    credit_limit: Optional[float] = Field(default=None, ge=0)
    balance: Optional[float] = Field(default=None, ge=0)
    emi: Optional[float] = Field(default=None, ge=0)
    due_date: Optional[str] = None
    statement_date: Optional[str] = None
    overdue_amount: Optional[float] = Field(default=None, ge=0)


class ActionStatusUpdate(BaseModel):
    status: Literal["pending", "done"]


class DisputeCreate(BaseModel):
    user_id: int
    account_id: Optional[int] = None
    issue: str
    reference_no: Optional[str] = None
    filed_on: Optional[str] = None

    @field_validator("issue")
    @classmethod
    def issue_not_empty(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Issue description cannot be empty")
        return cleaned


class DisputeStatusUpdate(BaseModel):
    status: Literal["open", "resolved"]


# ---------- Helper ----------

def fetch_user_bundle(conn, user_id: int):
    user_row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if not user_row:
        raise HTTPException(status_code=404, detail="User not found")
    accounts = [
        dict(r)
        for r in conn.execute("SELECT * FROM accounts WHERE user_id = ? ORDER BY id", (user_id,))
    ]
    disputes = [
        dict(r)
        for r in conn.execute("SELECT * FROM disputes WHERE user_id = ? ORDER BY id DESC", (user_id,))
    ]
    return dict(user_row), accounts, disputes


# ---------- Routes ----------

@app.get("/")
def root():
    return {"message": "Duenetra API is running", "docs": "/docs"}


@app.get("/users")
def list_users():
    conn = get_connection()
    users = [dict(r) for r in conn.execute("SELECT * FROM users ORDER BY id")]
    conn.close()
    return users


@app.post("/users", status_code=201)
def create_user(payload: UserCreate):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO users (name, salary_day, enquiries_6m) VALUES (?, ?, ?)",
        (payload.name.strip(), payload.salary_day, payload.enquiries_6m),
    )
    new_id = cursor.lastrowid
    conn.commit()
    user = dict(conn.execute("SELECT * FROM users WHERE id = ?", (new_id,)).fetchone())
    conn.close()
    return user


@app.get("/users/{user_id}/accounts")
def list_accounts(user_id: int):
    conn = get_connection()
    fetch_user_bundle(conn, user_id)
    rows = [
        dict(r)
        for r in conn.execute("SELECT * FROM accounts WHERE user_id = ? ORDER BY id", (user_id,))
    ]
    conn.close()
    return rows


@app.post("/accounts", status_code=201)
def create_account(payload: AccountCreate):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        INSERT INTO accounts
            (user_id, type, credit_limit, balance, emi, due_date, statement_date, overdue_amount)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            payload.user_id,
            payload.type,
            payload.credit_limit,
            payload.balance,
            payload.emi,
            payload.due_date,
            payload.statement_date,
            payload.overdue_amount,
        ),
    )
    new_id = cursor.lastrowid
    conn.commit()
    row = dict(conn.execute("SELECT * FROM accounts WHERE id = ?", (new_id,)).fetchone())
    conn.close()
    return row


@app.put("/accounts/{account_id}")
def update_account(account_id: int, payload: AccountUpdate):
    conn = get_connection()
    existing = conn.execute("SELECT * FROM accounts WHERE id = ?", (account_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Account not found")

    data = dict(existing)
    updates = payload.model_dump(exclude_unset=True)
    data.update(updates)

    conn.execute(
        """
        UPDATE accounts
        SET credit_limit = ?, balance = ?, emi = ?, due_date = ?, statement_date = ?, overdue_amount = ?
        WHERE id = ?
        """,
        (
            data["credit_limit"],
            data["balance"],
            data["emi"],
            data["due_date"],
            data["statement_date"],
            data["overdue_amount"],
            account_id,
        ),
    )
    conn.commit()
    updated = dict(conn.execute("SELECT * FROM accounts WHERE id = ?", (account_id,)).fetchone())
    conn.close()
    return updated


@app.get("/users/{user_id}/diagnosis")
def get_diagnosis(user_id: int):
    conn = get_connection()
    user, accounts, disputes = fetch_user_bundle(conn, user_id)
    conn.close()
    return diagnose_user(user, accounts, disputes)


def action_key(title: str) -> str:
    """Normalize dynamic day counts so items aren't duplicated as days pass."""
    k = re.sub(r"due in \d+ day\(s\)", "due soon", title)
    k = re.sub(r"\(open \d+ days\)", "(open >30 days)", k)
    return k.strip().lower()


@app.get("/users/{user_id}/actions")
def list_actions(user_id: int):
    conn = get_connection()
    user, accounts, disputes = fetch_user_bundle(conn, user_id)

    diagnosis = diagnose_user(user, accounts, disputes)
    live_items = diagnosis["actions"]
    live_by_key = {action_key(item["title"]): item for item in live_items}

    existing_rows = [
        dict(r)
        for r in conn.execute("SELECT * FROM actions WHERE user_id = ? ORDER BY id", (user_id,))
    ]
    existing_by_key = {action_key(r["title"]): r for r in existing_rows}

    changed = False

    # 1. Remove outdated pending actions (keep all 'done' items!)
    for row in existing_rows:
        k = action_key(row["title"])
        if row["status"] == "pending" and k not in live_by_key:
            conn.execute("DELETE FROM actions WHERE id = ?", (row["id"],))
            changed = True

    # 2. Add new recommendations not already present
    for k, item in live_by_key.items():
        if k not in existing_by_key:
            conn.execute(
                """
                INSERT INTO actions (user_id, title, reason, priority, due_date, status)
                VALUES (?, ?, ?, ?, ?, 'pending')
                """,
                (user_id, item["title"], item["reason"], item["priority"], item["due_date"]),
            )
            changed = True

    if changed:
        conn.commit()

    rows = [
        dict(r)
        for r in conn.execute("SELECT * FROM actions WHERE user_id = ? ORDER BY id", (user_id,))
    ]
    conn.close()
    return rows


@app.patch("/actions/{action_id}")
def update_action_status(action_id: int, payload: ActionStatusUpdate):
    conn = get_connection()
    existing = conn.execute("SELECT * FROM actions WHERE id = ?", (action_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Action not found")

    conn.execute("UPDATE actions SET status = ? WHERE id = ?", (payload.status, action_id))
    conn.commit()
    updated = dict(conn.execute("SELECT * FROM actions WHERE id = ?", (action_id,)).fetchone())
    conn.close()
    return updated


@app.get("/users/{user_id}/disputes")
def list_disputes(user_id: int):
    conn = get_connection()
    fetch_user_bundle(conn, user_id)
    rows = [
        dict(r)
        for r in conn.execute("SELECT * FROM disputes WHERE user_id = ? ORDER BY id DESC", (user_id,))
    ]
    conn.close()
    return rows


@app.post("/disputes", status_code=201)
def create_dispute(payload: DisputeCreate):
    conn = get_connection()
    fetch_user_bundle(conn, payload.user_id)
    filed_on = payload.filed_on or date.today().isoformat()
    cursor = conn.cursor()
    cursor.execute(
        """
        INSERT INTO disputes (user_id, account_id, issue, reference_no, filed_on, status)
        VALUES (?, ?, ?, ?, ?, 'open')
        """,
        (
            payload.user_id,
            payload.account_id,
            payload.issue.strip(),
            payload.reference_no,
            filed_on,
        ),
    )
    new_id = cursor.lastrowid
    conn.commit()
    row = dict(conn.execute("SELECT * FROM disputes WHERE id = ?", (new_id,)).fetchone())
    conn.close()
    return row


@app.patch("/disputes/{dispute_id}")
def update_dispute_status(dispute_id: int, payload: DisputeStatusUpdate):
    conn = get_connection()
    existing = conn.execute("SELECT * FROM disputes WHERE id = ?", (dispute_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Dispute not found")

    conn.execute("UPDATE disputes SET status = ? WHERE id = ?", (payload.status, dispute_id))
    conn.commit()
    updated = dict(conn.execute("SELECT * FROM disputes WHERE id = ?", (dispute_id,)).fetchone())
    conn.close()
    return updated