import { useEffect, useState } from "react";
import { api } from "./api";
import { DisputeTracker, EmiCalculator, LearnPage } from "./BonusTabs";

const formatINR = (num) =>
  "₹" + Math.round(Number(num || 0)).toLocaleString("en-IN");

function utilColor(pct) {
  if (pct <= 30) return "var(--green)";
  if (pct <= 50) return "var(--amber)";
  return "var(--red)";
}

function utilLabel(pct) {
  if (pct <= 30) return "Healthy (≤ 30%)";
  if (pct <= 50) return "Caution (31–50%, demo band)";
  return "High (> 50%)";
}

function priorityClass(priority) {
  const p = (priority || "").toLowerCase();
  if (p === "high") return "badge badge-high";
  if (p === "medium") return "badge badge-medium";
  return "badge badge-low";
}

const DEMO_HINTS = {
  Riya: "High card use (₹72k / ₹1L), due soon & 4 enquiries",
  Arjun: "Missed EMI payment + dispute open > 30 days",
  Meera: "New to credit (no cards or loans yet)",
};

export default function App() {
  const [users, setUsers] = useState([]);
  const [activeUserId, setActiveUserId] = useState(null);
  const [diagnosis, setDiagnosis] = useState(null);
  const [actions, setActions] = useState([]);
  const [payAmount, setPayAmount] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState("dashboard"); // "dashboard" | "disputes" | "emi" | "learn"

  // "Add my details" form state
  const [name, setName] = useState("");
  const [salaryDay, setSalaryDay] = useState(1);
  const [enquiries, setEnquiries] = useState(0);
  const [hasNoCredit, setHasNoCredit] = useState(false);
  const [accType, setAccType] = useState("credit_card");
  const [creditLimit, setCreditLimit] = useState(100000);
  const [balance, setBalance] = useState(50000);
  const [emi, setEmi] = useState(0);
  const [dueDate, setDueDate] = useState("");
  const [statementDate, setStatementDate] = useState("");
  const [overdue, setOverdue] = useState(0);

  async function loadUsers() {
    try {
      setError("");
      const data = await api.getUsers();
      setUsers(data);
    } catch (err) {
      setError("Could not reach FastAPI backend on http://127.0.0.1:8000. Is uvicorn running?");
    }
  }

  async function loadDashboard(userId) {
    setLoading(true);
    setError("");
    try {
      const [diagData, actionData] = await Promise.all([
        api.getDiagnosis(userId),
        api.getActions(userId),
      ]);
      setDiagnosis(diagData);
      setActions(actionData);
      setPayAmount(0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  useEffect(() => {
    if (activeUserId !== null) {
      loadDashboard(activeUserId);
    }
  }, [activeUserId]);

  async function handleToggleAction(action) {
    const nextStatus = action.status === "done" ? "pending" : "done";
    try {
      const updated = await api.updateActionStatus(action.id, nextStatus);
      setActions((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateUser(e) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter your name.");
      return;
    }
    setError("");
    try {
      const newUser = await api.createUser({
        name: name.trim(),
        salary_day: Number(salaryDay) || 1,
        enquiries_6m: Number(enquiries) || 0,
      });

      if (!hasNoCredit) {
        await api.createAccount({
          user_id: newUser.id,
          type: accType,
          credit_limit: accType === "credit_card" ? Number(creditLimit) || 0 : 0,
          balance: Number(balance) || 0,
          emi: accType === "loan" ? Number(emi) || 0 : 0,
          due_date: dueDate || null,
          statement_date: accType === "credit_card" ? statementDate || null : null,
          overdue_amount: Number(overdue) || 0,
        });
      }

      await loadUsers();
      setActiveUserId(newUser.id);
      setName("");
    } catch (err) {
      setError(err.message);
    }
  }

  const summary = diagnosis?.summary;
  const topActions = diagnosis?.actions?.slice(0, 3) || [];
  const totalLimit = summary?.total_limit || 0;
  const currentBalance = summary?.total_card_balance || 0;
  const newBalance = Math.max(0, currentBalance - payAmount);
  const simulatedPct =
    totalLimit > 0 ? Math.round((newBalance / totalLimit) * 1000) / 10 : 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand" onClick={() => setActiveUserId(null)}>
          <div className="brand-badge">D</div>
          <div>
            <h1>Duenetra</h1>
            <span>Credit-health action planner (India)</span>
          </div>
        </div>

        <nav className="nav-tabs">
          <button
            className={`tab-btn ${activeUserId === null && tab !== "learn" && tab !== "emi" ? "active" : ""}`}
            onClick={() => {
              setActiveUserId(null);
              setTab("dashboard");
            }}
          >
            Start / Switch User
          </button>
          {activeUserId !== null && (
            <>
              <button
                className={`tab-btn ${tab === "dashboard" ? "active" : ""}`}
                onClick={() => setTab("dashboard")}
              >
                Dashboard
              </button>
              <button
                className={`tab-btn ${tab === "disputes" ? "active" : ""}`}
                onClick={() => setTab("disputes")}
              >
                Disputes
              </button>
            </>
          )}
          <button
            className={`tab-btn ${tab === "emi" ? "active" : ""}`}
            onClick={() => setTab("emi")}
          >
            EMI Calculator
          </button>
          <button
            className={`tab-btn ${tab === "learn" ? "active" : ""}`}
            onClick={() => setTab("learn")}
          >
            Learn
          </button>
        </nav>
      </header>

      <div className="disclaimer">
        Demo prototype using dummy data only. Duenetra does not connect to CIBIL/bureaus
        and never predicts exact credit score points.
      </div>

      {error && <div className="error-box">{error}</div>}

      {/* ---------- START PAGE ---------- */}
      {tab === "dashboard" && activeUserId === null && (
        <>
          <section className="hero">
            <h2>Know what to fix first, by when, and how much to pay.</h2>
            <p>
              A score alone doesn&apos;t tell you what to do next. Duenetra turns your card
              limits, balances, EMIs, and due dates into a clear, rule-based action plan.
            </p>
          </section>

          <div className="grid-2">
            {/* Left: Try a demo user */}
            <div className="card">
              <h3>Try a demo user</h3>
              <p className="muted" style={{ marginBottom: 14 }}>
                Jump straight into a realistic Indian scenario saved in SQLite.
              </p>

              {users.map((u) => (
                <button
                  key={u.id}
                  className="user-pill"
                  onClick={() => setActiveUserId(u.id)}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>{u.name}</div>
                    <div className="muted">
                      {DEMO_HINTS[u.name] ||
                        `Salary day ${u.salary_day} · ${u.enquiries_6m} enquiries (6m)`}
                    </div>
                  </div>
                  <span style={{ color: "var(--primary)", fontWeight: 700 }}>Open →</span>
                </button>
              ))}
            </div>

            {/* Right: Add my details form */}
            <div className="card">
              <h3>Add my details</h3>
              <p className="muted" style={{ marginBottom: 12 }}>
                New user onboarding form (saves directly to SQLite and opens your plan).
              </p>

              <form onSubmit={handleCreateUser}>
                <div className="form-row">
                  <label>Full Name</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Aarav"
                  />
                </div>

                <div className="form-grid">
                  <div className="form-row">
                    <label>Salary Day (1–31)</label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      value={salaryDay}
                      onChange={(e) => setSalaryDay(e.target.value)}
                    />
                  </div>
                  <div className="form-row">
                    <label>Loan/Card Apps (last 6m)</label>
                    <input
                      type="number"
                      min="0"
                      value={enquiries}
                      onChange={(e) => setEnquiries(e.target.value)}
                    />
                  </div>
                </div>

                <div className="checkbox-row" style={{ marginBottom: 12 }}>
                  <input
                    type="checkbox"
                    id="no-credit"
                    checked={hasNoCredit}
                    onChange={(e) => setHasNoCredit(e.target.checked)}
                  />
                  <label htmlFor="no-credit" className="muted">
                    I have no credit card or loan yet (new to credit)
                  </label>
                </div>

                {!hasNoCredit && (
                  <>
                    <div className="form-row">
                      <label>Account Type</label>
                      <select
                        value={accType}
                        onChange={(e) => setAccType(e.target.value)}
                      >
                        <option value="credit_card">Credit Card</option>
                        <option value="loan">Loan</option>
                      </select>
                    </div>

                    <div className="form-grid">
                      {accType === "credit_card" ? (
                        <div className="form-row">
                          <label>Credit Limit (₹)</label>
                          <input
                            type="number"
                            value={creditLimit}
                            onChange={(e) => setCreditLimit(e.target.value)}
                          />
                        </div>
                      ) : (
                        <div className="form-row">
                          <label>Monthly EMI (₹)</label>
                          <input
                            type="number"
                            value={emi}
                            onChange={(e) => setEmi(e.target.value)}
                          />
                        </div>
                      )}

                      <div className="form-row">
                        <label>Current Balance (₹)</label>
                        <input
                          type="number"
                          value={balance}
                          onChange={(e) => setBalance(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="form-grid">
                      <div className="form-row">
                        <label>Due Date</label>
                        <input
                          type="date"
                          value={dueDate}
                          onChange={(e) => setDueDate(e.target.value)}
                        />
                      </div>
                      {accType === "credit_card" ? (
                        <div className="form-row">
                          <label>Statement Date</label>
                          <input
                            type="date"
                            value={statementDate}
                            onChange={(e) => setStatementDate(e.target.value)}
                          />
                        </div>
                      ) : (
                        <div className="form-row">
                          <label>Overdue Amount (₹)</label>
                          <input
                            type="number"
                            value={overdue}
                            onChange={(e) => setOverdue(e.target.value)}
                          />
                        </div>
                      )}
                    </div>

                    {accType === "credit_card" && (
                      <div className="form-row">
                        <label>Overdue Amount (₹)</label>
                        <input
                          type="number"
                          value={overdue}
                          onChange={(e) => setOverdue(e.target.value)}
                        />
                      </div>
                    )}
                  </>
                )}

                <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>
                  Save &amp; See My Plan
                </button>
              </form>
            </div>
          </div>
        </>
      )}

      {/* ---------- DASHBOARD ---------- */}
      {tab === "dashboard" && activeUserId !== null && (
        <>
          {loading || !diagnosis ? (
            <div className="card">Loading {users.find((u) => u.id === activeUserId)?.name}'s plan...</div>
          ) : (
            <>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 14,
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <h2>{diagnosis.user.name}'s Credit-Health Plan</h2>
                  <span className="muted">
                    Salary day: {diagnosis.user.salary_day} · Recent applications (6m):{" "}
                    {diagnosis.user.enquiries_6m}
                  </span>
                </div>
                <button className="btn btn-outline" onClick={() => setActiveUserId(null)}>
                  ← Switch User
                </button>
              </div>

              {/* KPI Strip */}
              <div className="grid-3">
                <div className="card">
                  <div className="kpi-label">Card Utilisation</div>
                  <div
                    className="kpi-value"
                    style={{
                      color: totalLimit > 0 ? utilColor(summary.utilisation_pct) : "var(--text)",
                    }}
                  >
                    {totalLimit > 0 ? `${summary.utilisation_pct}%` : "N/A"}
                  </div>
                  <div className="muted">
                    {totalLimit > 0
                      ? `${formatINR(currentBalance)} of ${formatINR(totalLimit)}`
                      : "No credit card added"}
                  </div>
                </div>

                <div className="card">
                  <div className="kpi-label">Monthly Loan EMI</div>
                  <div className="kpi-value">{formatINR(summary.total_emi)}</div>
                  <div className="muted">Total active EMIs</div>
                </div>

                <div className="card">
                  <div className="kpi-label">Overdue Amount</div>
                  <div
                    className="kpi-value"
                    style={{
                      color: summary.total_overdue > 0 ? "var(--red)" : "var(--green)",
                    }}
                  >
                    {formatINR(summary.total_overdue)}
                  </div>
                  <div className="muted">
                    {summary.total_overdue > 0 ? "Clear this first" : "No missed payments"}
                  </div>
                </div>
              </div>

              <div className="grid-2">
                {/* Top 3 actions */}
                <div className="card">
                  <h3>Top 3 Actions (Rule Engine)</h3>
                  {topActions.length === 0 ? (
                    <div className="success-box">
                      No urgent issues detected for this profile. Keep paying on time!
                    </div>
                  ) : (
                    topActions.map((item, idx) => (
                      <div key={idx} className="action-item">
                        <div className="action-header">
                          <div className="action-title">
                            {idx + 1}. {item.title}
                          </div>
                          <span className={priorityClass(item.priority)}>
                            {item.priority}
                          </span>
                        </div>
                        <p className="muted">{item.reason}</p>
                        {item.due_date && (
                          <div className="muted" style={{ marginTop: 6, fontWeight: 600 }}>
                            Target date: {item.due_date}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* Utilisation what-if slider */}
                <div className="card">
                  <h3>Utilisation What-If Slider</h3>
                  {totalLimit > 0 ? (
                    <>
                      <p className="muted">
                        See how paying before your statement date changes your reported card
                        utilisation (utilisation % only, not predicted score points).
                      </p>

                      <div className="spacer-top">
                        <strong>If I pay {formatINR(payAmount)}:</strong>{" "}
                        <span className="muted">
                          usage changes from{" "}
                          <strong>{summary.utilisation_pct}%</strong> to{" "}
                          <strong style={{ color: utilColor(simulatedPct) }}>
                            {simulatedPct}%
                          </strong>
                        </span>
                      </div>

                      <input
                        type="range"
                        className="slider"
                        min={0}
                        max={Math.round(currentBalance)}
                        step={500}
                        value={payAmount}
                        onChange={(e) => setPayAmount(Number(e.target.value))}
                      />

                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 12,
                          color: "var(--muted)",
                        }}
                      >
                        <span>₹0</span>
                        <span>{formatINR(currentBalance)}</span>
                      </div>

                      <div className="meter-track">
                        <div
                          className="meter-fill"
                          style={{
                            width: `${Math.min(100, simulatedPct)}%`,
                            background: utilColor(simulatedPct),
                          }}
                        />
                      </div>

                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: 13,
                          color: utilColor(simulatedPct),
                        }}
                      >
                        {utilLabel(simulatedPct)} · Remaining balance: {formatINR(newBalance)}
                      </div>
                    </>
                  ) : (
                    <p className="muted">
                      This user has no credit card yet. Pick <strong>Riya</strong> (or add a
                      credit card) to try the interactive utilisation slider.
                    </p>
                  )}
                </div>
              </div>

              {/* Action checklist */}
              <div className="card spacer-top">
                <h3>Action Checklist (Saved in SQLite)</h3>
                <p className="muted" style={{ marginBottom: 12 }}>
                  Tick tasks as you complete them. Changes persist even if you refresh the page.
                </p>

                {actions.length === 0 ? (
                  <p className="muted">No tasks in checklist.</p>
                ) : (
                  actions.map((action) => (
                    <div
                      key={action.id}
                      className={`action-item ${action.status === "done" ? "done" : ""}`}
                    >
                      <div className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={action.status === "done"}
                          onChange={() => handleToggleAction(action)}
                        />
                        <div style={{ flex: 1 }}>
                          <div className="action-header">
                            <span className="action-title">{action.title}</span>
                            <span className={priorityClass(action.priority)}>
                              {action.priority}
                            </span>
                          </div>
                          <p className="muted">{action.reason}</p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </>
      )}

      {tab === "learn" && <LearnPage />}
      {tab === "emi" && <EmiCalculator />}
      {tab === "disputes" && activeUserId !== null && (
        <DisputeTracker
          userId={activeUserId}
          userName={diagnosis?.user?.name || "User"}
          onChange={() => loadDashboard(activeUserId)}
        />
      )}
    </div>
  );
}