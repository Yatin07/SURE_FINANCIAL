from datetime import date
from typing import Any

PRIORITY_RANK = {"High": 0, "Medium": 1, "Low": 2}


def parse_iso(value: str | None) -> date | None:
    if not value:
        return None
    try:
        return date.fromisoformat(value)
    except ValueError:
        return None


def diagnose_user(
    user: dict[str, Any],
    accounts: list[dict[str, Any]],
    disputes: list[dict[str, Any]],
    today: date | None = None,
) -> dict[str, Any]:
    today = today or date.today()
    recommendations: list[dict[str, Any]] = []

    cards = [a for a in accounts if a["type"] == "credit_card"]
    total_limit = sum(float(c["credit_limit"] or 0) for c in cards)
    total_card_balance = sum(float(c["balance"] or 0) for c in cards)
    total_emi = sum(float(a["emi"] or 0) for a in accounts)
    total_overdue = sum(float(a["overdue_amount"] or 0) for a in accounts)

    utilisation_pct = (
        round((total_card_balance / total_limit) * 100, 1) if total_limit > 0 else 0.0
    )

    # Rule 5: No credit history (thin file)
    if len(accounts) == 0:
        recommendations.append(
            {
                "title": "Start safely with an FD-backed secured card",
                "reason": (
                    "You have no active credit cards or loans yet. A secured card backed "
                    "by a small Fixed Deposit (FD) lets you build payment history with low "
                    "risk—keep usage under 30% and pay the full bill on time."
                ),
                "priority": "Low",
                "due_date": None,
            }
        )

    for acc in accounts:
        label = "credit card" if acc["type"] == "credit_card" else "loan"
        overdue = float(acc["overdue_amount"] or 0)
        balance = float(acc["balance"] or 0)
        limit = float(acc["credit_limit"] or 0)
        due = parse_iso(acc.get("due_date"))
        statement = parse_iso(acc.get("statement_date"))

        # Rule 1: Overdue amount > 0
        if overdue > 0:
            recommendations.append(
                {
                    "title": f"Clear overdue ₹{overdue:,.0f} on your {label}",
                    "reason": (
                        f"Overdue amounts hurt payment history, which is commonly the "
                        f"biggest factor in a credit score. Clearing ₹{overdue:,.0f} stops "
                        f"further late-payment damage."
                    ),
                    "priority": "High",
                    "due_date": today.isoformat(),
                }
            )

        # Rule 2: Card utilisation > 30%
        if acc["type"] == "credit_card" and limit > 0:
            usage_pct = (balance / limit) * 100
            if usage_pct > 30:
                target_balance = 0.30 * limit
                pay_needed = balance - target_balance
                when_text = (
                    f"before {statement.isoformat()}" if statement else "before your statement date"
                )
                recommendations.append(
                    {
                        "title": f"Pay ₹{pay_needed:,.0f} to bring card use to 30%",
                        "reason": (
                            f"Your card balance is ₹{balance:,.0f} of ₹{limit:,.0f} "
                            f"({usage_pct:.1f}%). Paying ₹{pay_needed:,.0f} {when_text} helps "
                            f"keep reported utilisation at or below the 30% guideline."
                        ),
                        "priority": "Medium",
                        "due_date": statement.isoformat() if statement else None,
                    }
                )

        # Rule 3: Due date within 7 days
        if due is not None:
            days_left = (due - today).days
            if 0 <= days_left <= 7:
                amount_text = (
                    f"the full statement amount ({f'₹{balance:,.0f}'})"
                    if acc["type"] == "credit_card"
                    else f"your EMI of ₹{float(acc['emi'] or 0):,.0f}"
                )
                recommendations.append(
                    {
                        "title": f"Pay full {label} bill due in {days_left} day(s)",
                        "reason": (
                            f"Your {label} due date is {due.isoformat()}. Paying "
                            f"{amount_text} on time protects your payment history."
                        ),
                        "priority": "High",
                        "due_date": due.isoformat(),
                    }
                )

    # Rule 4: 3+ credit applications (enquiries) in 6 months
    enquiries = int(user.get("enquiries_6m") or 0)
    if enquiries >= 3:
        recommendations.append(
            {
                "title": "Pause new loan or card applications",
                "reason": (
                    f"You have {enquiries} credit applications in the last 6 months. "
                    f"Frequent hard enquiries can signal credit hunger—avoid applying "
                    f"for a few months unless urgent."
                ),
                "priority": "Medium",
                "due_date": None,
            }
        )

    # Rule 6: Dispute unresolved after 30 days
    for disp in disputes:
        if disp.get("status") != "open":
            continue
        filed = parse_iso(disp.get("filed_on"))
        if filed is None:
            continue
        age_days = (today - filed).days
        if age_days > 30:
            ref = disp.get("reference_no") or "N/A"
            recommendations.append(
                {
                    "title": f"Escalate dispute {ref} (open {age_days} days)",
                    "reason": (
                        f"Your dummy dispute '{disp['issue']}' was filed on "
                        f"{filed.isoformat()} and is past the 30-day resolution window. "
                        f"Escalate with the bureau/lender and ask for status and "
                        f"applicable compensation."
                    ),
                    "priority": "High",
                    "due_date": today.isoformat(),
                }
            )

    # Sort: High -> Medium -> Low, then earliest due date first
    recommendations.sort(
        key=lambda item: (
            PRIORITY_RANK.get(item["priority"], 9),
            item["due_date"] or "9999-12-31",
        )
    )

    return {
        "user": user,
        "summary": {
            "total_limit": round(total_limit, 2),
            "total_card_balance": round(total_card_balance, 2),
            "utilisation_pct": utilisation_pct,
            "total_emi": round(total_emi, 2),
            "total_overdue": round(total_overdue, 2),
        },
        "actions": recommendations,
    }


if __name__ == "__main__":
    from database import get_connection

    conn = get_connection()
    users = [dict(r) for r in conn.execute("SELECT * FROM users ORDER BY id")]
    for u in users:
        accs = [
            dict(r)
            for r in conn.execute("SELECT * FROM accounts WHERE user_id = ?", (u["id"],))
        ]
        disps = [
            dict(r)
            for r in conn.execute("SELECT * FROM disputes WHERE user_id = ?", (u["id"],))
        ]
        result = diagnose_user(u, accs, disps)
        print(f"\n=== {u['name']} | Card use: {result['summary']['utilisation_pct']}% ===")
        for a in result["actions"]:
            print(f"  [{a['priority']}] {a['title']} (due: {a['due_date']})")
    conn.close()