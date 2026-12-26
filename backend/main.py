import re
from datetime import date
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from database import get_connection, init_db
from rules import diagnose_user
from seed import seed_data

app = FastAPI(title="Duenetra API")

# Allow local Vite app and Vercel frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup():
    init_db()
    seed_data()


# ---------- Request Validation ----------

class UserIn(BaseModel):
    name: str = Field(min_length=1)
    salary_day: int = Field(default=1, ge=1, le=31)
    enquiries_6m: int = Field(default=0, ge=0)


class AccountIn(BaseModel):
    user_id: int
    type: Literal["credit_card", "loan"]
    credit_limit: float = Field(default=0, ge=0)
    balance: float = Field(default=0, ge=0)
    emi: float = Field(default=0, ge=0)
    due_date: Optional[str] = None
    statement_date: Optional[str] = None
    overdue_amount: float = Field(default=0, ge=0)


class AccountEdit(BaseModel):
    credit_limit: Optional[float] = Field(default=None, ge=0)
    balance: Optional[float] = Field(default=None, ge=0)
    emi: Optional[float] = Field(default=None, ge=0)
    due_date: Optional[str] = None
    statement_date: Optional[str] = None
    overdue_amount: Optional[float] = Field(default=None, ge=0)


class StatusIn(BaseModel):
    status: str


class DisputeIn(BaseModel):
    user_id: int
    account_id: Optional[int] = None
    issue: str = Field(min_length=1)
    reference_no: Optional[str] = None
    filed_on: Optional[str] = None


# ---------- Small Helpers ----------

def get_user_data(conn, user_id: int):
    user = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if not user:
        conn.close()
        raise HTTPException(status_code=404, detail="User not found")
    accounts = [dict(r) for r in conn.execute("SELECT * FROM accounts WHERE user_id = ? ORDER BY id", (user_id,))]
    disputes = [dict(r) for r in conn.execute("SELECT * FROM disputes WHERE user_id = ? ORDER BY id DESC", (user_id,))]
    return dict(user), accounts, disputes


def action_key(title: str) -> str:
    title = re.sub(r"due in \d+ day\(s\)", "due soon", title)
    return re.sub(r"\(open \d+ days\)", "(open >30 days)", title).strip().lower()


def clean_text(value: str, label: str) -> str:
    text = value.strip()
    if not text:
        raise HTTPException(status_code=422, detail=f"{label} cannot be empty")
    return text


# ---------- Routes ----------

@app.get("/")
def home():
    return {"message": "Duenetra API is running", "docs": "/docs"}


@app.get("/users")
def list_users():
    conn = get_connection()
    rows = [dict(r) for r in conn.execute("SELECT * FROM users ORDER BY id")]
    conn.close()
    return rows


@app.post("/users", status_code=201)
def create_user(data: UserIn):
    name = clean_text(data.name, "Name")
    conn = get_connection()
    cur = conn.execute(
        "INSERT INTO users (name, salary_day, enquiries_6m) VALUES (?, ?, ?)",
        (name, data.salary_day, data.enquiries_6m),
    )
    conn.commit()
    row = dict(conn.execute("SELECT * FROM users WHERE id = ?", (cur.lastrowid,)).fetchone())
    conn.close()
    return row


@app.get("/users/{user_id}/accounts")
def list_accounts(user_id: int):
    conn = get_connection()
    _, accounts, _ = get_user_data(conn, user_id)
    conn.close()
    return accounts


@app.post("/accounts", status_code=201)
def create_account(data: AccountIn):
    conn = get_connection()
    cur = conn.execute(
        """INSERT INTO accounts
           (user_id, type, credit_limit, balance, emi, due_date, statement_date, overdue_amount)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (data.user_id, data.type, data.credit_limit, data.balance, data.emi,
         data.due_date, data.statement_date, data.overdue_amount),
    )
    conn.commit()
    row = dict(conn.execute("SELECT * FROM accounts WHERE id = ?", (cur.lastrowid,)).fetchone())
    conn.close()
    return row


@app.put("/accounts/{account_id}")
def edit_account(account_id: int, data: AccountEdit):
    conn = get_connection()
    old = conn.execute("SELECT * FROM accounts WHERE id = ?", (account_id,)).fetchone()
    if not old:
        conn.close()
        raise HTTPException(status_code=404, detail="Account not found")

    updated = {**dict(old), **data.model_dump(exclude_unset=True)}
    conn.execute(
        """UPDATE accounts SET credit_limit=?, balance=?, emi=?, due_date=?,
           statement_date=?, overdue_amount=? WHERE id=?""",
        (updated["credit_limit"], updated["balance"], updated["emi"], updated["due_date"],
         updated["statement_date"], updated["overdue_amount"], account_id),
    )
    conn.commit()
    row = dict(conn.execute("SELECT * FROM accounts WHERE id = ?", (account_id,)).fetchone())
    conn.close()
    return row


@app.get("/users/{user_id}/diagnosis")
def get_diagnosis(user_id: int):
    conn = get_connection()
    user, accounts, disputes = get_user_data(conn, user_id)
    conn.close()
    return diagnose_user(user, accounts, disputes)


@app.get("/users/{user_id}/actions")
def list_actions(user_id: int):
    conn = get_connection()
    user, accounts, disputes = get_user_data(conn, user_id)

    live = {action_key(a["title"]): a for a in diagnose_user(user, accounts, disputes)["actions"]}
    saved = [dict(r) for r in conn.execute("SELECT * FROM actions WHERE user_id = ? ORDER BY id", (user_id,))]
    saved_keys = {action_key(r["title"]) for r in saved}

    # Remove outdated pending items (keep 'done' items)
    for r in saved:
        if r["status"] == "pending" and action_key(r["title"]) not in live:
            conn.execute("DELETE FROM actions WHERE id = ?", (r["id"],))

    # Add newly triggered rules
    for k, a in live.items():
        if k not in saved_keys:
            conn.execute(
                "INSERT INTO actions (user_id, title, reason, priority, due_date, status) VALUES (?, ?, ?, ?, ?, 'pending')",
                (user_id, a["title"], a["reason"], a["priority"], a["due_date"]),
            )

    conn.commit()
    rows = [dict(r) for r in conn.execute("SELECT * FROM actions WHERE user_id = ? ORDER BY id", (user_id,))]
    conn.close()
    return rows


@app.patch("/actions/{action_id}")
def update_action(action_id: int, data: StatusIn):
    if data.status not in ("pending", "done"):
        raise HTTPException(status_code=422, detail="status must be 'pending' or 'done'")
    conn = get_connection()
    if not conn.execute("SELECT id FROM actions WHERE id = ?", (action_id,)).fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Action not found")
    conn.execute("UPDATE actions SET status = ? WHERE id = ?", (data.status, action_id))
    conn.commit()
    row = dict(conn.execute("SELECT * FROM actions WHERE id = ?", (action_id,)).fetchone())
    conn.close()
    return row


@app.get("/users/{user_id}/disputes")
def list_disputes(user_id: int):
    conn = get_connection()
    _, _, disputes = get_user_data(conn, user_id)
    conn.close()
    return disputes


@app.post("/disputes", status_code=201)
def create_dispute(data: DisputeIn):
    issue = clean_text(data.issue, "Issue")
    conn = get_connection()
    get_user_data(conn, data.user_id)
    cur = conn.execute(
        "INSERT INTO disputes (user_id, account_id, issue, reference_no, filed_on, status) VALUES (?, ?, ?, ?, ?, 'open')",
        (data.user_id, data.account_id, issue, data.reference_no, data.filed_on or date.today().isoformat()),
    )
    conn.commit()
    row = dict(conn.execute("SELECT * FROM disputes WHERE id = ?", (cur.lastrowid,)).fetchone())
    conn.close()
    return row


@app.patch("/disputes/{dispute_id}")
def update_dispute(dispute_id: int, data: StatusIn):
    if data.status not in ("open", "resolved"):
        raise HTTPException(status_code=422, detail="status must be 'open' or 'resolved'")
    conn = get_connection()
    if not conn.execute("SELECT id FROM disputes WHERE id = ?", (dispute_id,)).fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Dispute not found")
    conn.execute("UPDATE disputes SET status = ? WHERE id = ?", (data.status, dispute_id))
    conn.commit()
    row = dict(conn.execute("SELECT * FROM disputes WHERE id = ?", (dispute_id,)).fetchone())
    conn.close()
    return row
