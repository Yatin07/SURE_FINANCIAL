import { useEffect, useState } from "react";
import { api } from "./api";

const formatINR = (num) =>
    "₹" + Math.round(Number(num || 0)).toLocaleString("en-IN");

function utilColor(pct) {
    if (pct <= 30) return "var(--green)";
    if (pct <= 50) return "var(--amber)";
    return "var(--red)";
}

/* ---------- 1. LEARN PAGE ---------- */
export function LearnPage() {
    const [limit] = useState(100000);
    const [used, setUsed] = useState(72000);
    const pct = Math.round((used / limit) * 1000) / 10;

    const weights = [
        { label: "Payment History (EMIs & card bills on time)", value: 35, color: "#2563eb" },
        { label: "Credit Utilisation (% of card limit used)", value: 30, color: "#0ea5e9" },
        { label: "Credit Age (how long accounts stay open)", value: 10, color: "#6366f1" },
        { label: "Credit Mix (cards + loans)", value: 10, color: "#14b8a6" },
        { label: "New Applications (hard enquiries)", value: 10, color: "#f59e0b" },
    ];

    return (
        <div style={{ display: "grid", gap: 16 }}>
            <div className="grid-2">
                <div className="card">
                    <h3>What is a credit score in India?</h3>
                    <p className="muted" style={{ marginBottom: 10 }}>
                        A 3-digit number from <strong>300 to 900</strong> (e.g., CIBIL) showing how
                        reliably you repay borrowed money. Above <strong>750</strong> is usually deemed
                        good and can help qualify for better loan terms.
                    </p>
                    <div className="meter-track" style={{ height: 16 }}>
                        <div
                            className="meter-fill"
                            style={{
                                width: "100%",
                                background:
                                    "linear-gradient(90deg, #dc2626 0%, #f59e0b 55%, #16a34a 80%, #15803d 100%)",
                            }}
                        />
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                        <span>300</span>
                        <span>650</span>
                        <span>750+ (Good)</span>
                        <span>900</span>
                    </div>
                </div>

                <div className="card">
                    <h3>India Facts (TransUnion CIBIL, Dec 2025)</h3>
                    <div className="grid-2" style={{ gap: 10 }}>
                        <div className="action-item" style={{ marginBottom: 0 }}>
                            <div className="kpi-value" style={{ color: "var(--primary)" }}>18.3 Cr</div>
                            <div className="muted">Indians self-monitoring their CIBIL score</div>
                        </div>
                        <div className="action-item" style={{ marginBottom: 0 }}>
                            <div className="kpi-value" style={{ color: "var(--green)" }}>45%</div>
                            <div className="muted">
                                of self-monitors improved their score within 6 months
                            </div>
                        </div>
                    </div>
                    <p className="muted" style={{ marginTop: 10 }}>
                        Myth bust: <strong>Checking your own score does NOT lower it.</strong> That's a
                        soft enquiry. Only lender checks for new loans/cards count as hard enquiries.
                    </p>
                </div>
            </div>

            <div className="card">
                <h3>What affects a credit score? (Approximate weights)</h3>
                <p className="muted" style={{ marginBottom: 12 }}>
                    Exact bureau formulas are private. These are commonly quoted, approximate guides.
                </p>
                {weights.map((w) => (
                    <div key={w.label} style={{ marginBottom: 10 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                            <span>{w.label}</span>
                            <strong>~{w.value}%</strong>
                        </div>
                        <div className="meter-track" style={{ height: 10, margin: "4px 0" }}>
                            <div
                                className="meter-fill"
                                style={{ width: `${w.value * 2.5}%`, background: w.color }}
                            />
                        </div>
                    </div>
                ))}
            </div>

            <div className="grid-2">
                <div className="card">
                    <h3>Try the Utilisation Rule</h3>
                    <p className="muted">
                        Suppose your card limit is <strong>₹1,00,000</strong>. Drag your balance to see
                        how usage moves between zones.
                    </p>
                    <div className="spacer-top">
                        Balance: <strong>{formatINR(used)}</strong> → Usage:{" "}
                        <strong style={{ color: utilColor(pct) }}>{pct}%</strong>
                    </div>
                    <input
                        type="range"
                        className="slider"
                        min={0}
                        max={limit}
                        step={1000}
                        value={used}
                        onChange={(e) => setUsed(Number(e.target.value))}
                    />
                    <div className="meter-track">
                        <div
                            className="meter-fill"
                            style={{ width: `${pct}%`, background: utilColor(pct) }}
                        />
                    </div>
                    <div className="muted">
                        Green: ≤ 30% (recommended) · Amber: 31–50% (demo band) · Red: &gt; 50%
                    </div>
                </div>

                <div className="card">
                    <h3>Do&apos;s &amp; Don&apos;ts</h3>
                    <ul style={{ paddingLeft: 18, fontSize: 14, display: "grid", gap: 6 }}>
                        <li>
                            <strong>Do</strong> pay EMIs and full card bills on or before the due date.
                        </li>
                        <li>
                            <strong>Do</strong> pay down high balances <em>before the statement date</em>.
                        </li>
                        <li>
                            <strong>Do</strong> check your report for errors and raise disputes promptly.
                        </li>
                        <li>
                            <strong>Don&apos;t</strong> apply for many loans or cards in a short window.
                        </li>
                        <li>
                            <strong>Don&apos;t</strong> pay only the minimum due and expect utilisation to stay low.
                        </li>
                    </ul>
                </div>
            </div>
        </div>
    );
}

/* ---------- 2. DISPUTE TRACKER ---------- */
export function DisputeTracker({ userId, userName, onChange }) {
    const [disputes, setDisputes] = useState([]);
    const [issue, setIssue] = useState("");
    const [refNo, setRefNo] = useState("");
    const [filedOn, setFiledOn] = useState(new Date().toISOString().slice(0, 10));
    const [error, setError] = useState("");

    async function loadDisputes() {
        if (!userId) return;
        try {
            const rows = await api.getDisputes(userId);
            setDisputes(rows);
        } catch (err) {
            setError(err.message);
        }
    }

    useEffect(() => {
        loadDisputes();
    }, [userId]);

    async function handleAdd(e) {
        e.preventDefault();
        if (!issue.trim()) {
            setError("Please describe the wrong entry.");
            return;
        }
        setError("");
        try {
            await api.createDispute({
                user_id: userId,
                issue: issue.trim(),
                reference_no: refNo.trim() || null,
                filed_on: filedOn,
            });
            setIssue("");
            setRefNo("");
            await loadDisputes();
            if (onChange) onChange();
        } catch (err) {
            setError(err.message);
        }
    }

    async function toggleStatus(d) {
        const next = d.status === "open" ? "resolved" : "open";
        try {
            await api.updateDisputeStatus(d.id, next);
            await loadDisputes();
            if (onChange) onChange();
        } catch (err) {
            setError(err.message);
        }
    }

    function daysOpen(dateStr) {
        const filed = new Date(dateStr);
        const now = new Date();
        const diff = Math.floor((now - filed) / (1000 * 60 * 60 * 24));
        return Math.max(0, diff);
    }

    return (
        <div className="grid-2">
            <div className="card">
                <h3>30-Day Dispute Tracker ({userName})</h3>
                <p className="muted" style={{ marginBottom: 12 }}>
                    Track wrong entries reported on your credit file and watch the 30-day resolution
                    window. (Demo entries only — not filed with any bureau.)
                </p>

                {error && <div className="error-box">{error}</div>}

                {disputes.length === 0 ? (
                    <div className="muted">No disputes logged for {userName} yet.</div>
                ) : (
                    disputes.map((d) => {
                        const age = daysOpen(d.filed_on);
                        const left = 30 - age;
                        const overdue = d.status === "open" && age > 30;
                        return (
                            <div key={d.id} className="action-item">
                                <div className="action-header">
                                    <div>
                                        <div className="action-title">{d.issue}</div>
                                        <div className="muted">
                                            Ref: {d.reference_no || "N/A"} · Filed: {d.filed_on}
                                        </div>
                                    </div>
                                    <span
                                        className={
                                            d.status === "resolved"
                                                ? "badge badge-low"
                                                : overdue
                                                    ? "badge badge-high"
                                                    : "badge badge-medium"
                                        }
                                    >
                                        {d.status === "resolved"
                                            ? "Resolved"
                                            : overdue
                                                ? `Escalate (${age}d)`
                                                : `${left}d left`}
                                    </span>
                                </div>
                                <button
                                    className="btn btn-outline"
                                    style={{ marginTop: 8, padding: "5px 10px", fontSize: 12 }}
                                    onClick={() => toggleStatus(d)}
                                >
                                    Mark as {d.status === "open" ? "Resolved" : "Open"}
                                </button>
                            </div>
                        );
                    })
                )}
            </div>

            <div className="card">
                <h3>Log a New Dispute (Dummy)</h3>
                <form onSubmit={handleAdd}>
                    <div className="form-row">
                        <label>What is wrong on the report?</label>
                        <input
                            value={issue}
                            onChange={(e) => setIssue(e.target.value)}
                            placeholder="e.g. Closed loan still showing active"
                        />
                    </div>
                    <div className="form-row">
                        <label>Reference Number (optional)</label>
                        <input
                            value={refNo}
                            onChange={(e) => setRefNo(e.target.value)}
                            placeholder="e.g. DEMO-DISP-5001"
                        />
                    </div>
                    <div className="form-row">
                        <label>Filed On</label>
                        <input
                            type="date"
                            value={filedOn}
                            onChange={(e) => setFiledOn(e.target.value)}
                        />
                    </div>
                    <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>
                        Save Dispute
                    </button>
                </form>
            </div>
        </div>
    );
}

/* ---------- 3. FLOATING-RATE EMI CALCULATOR ---------- */
function calcEMI(principal, annualRatePct, months) {
    if (principal <= 0 || months <= 0) return 0;
    const r = annualRatePct / 12 / 100;
    if (r === 0) return principal / months;
    return (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
}

function calcTenureForEMI(principal, annualRatePct, emi) {
    const r = annualRatePct / 12 / 100;
    if (r === 0) return Math.ceil(principal / emi);
    if (emi <= principal * r) return null; // EMI doesn't cover monthly interest
    return Math.ceil(Math.log(emi / (emi - principal * r)) / Math.log(1 + r));
}

export function EmiCalculator() {
    const [principal, setPrincipal] = useState(5000000);
    const [years, setYears] = useState(20);
    const [currentRate, setCurrentRate] = useState(9.0);
    const [marketRate, setMarketRate] = useState(8.5);
    const [hikePct, setHikePct] = useState(0.5);

    const months = Math.max(1, years * 12);
    const currentEmi = calcEMI(principal, currentRate, months);
    const marketEmi = calcEMI(principal, marketRate, months);
    const monthlySaving = currentEmi - marketEmi;
    const totalSaving = monthlySaving * months;

    const hikedRate = currentRate + hikePct;
    const hikedEmi = calcEMI(principal, hikedRate, months);
    const stretchedMonths = calcTenureForEMI(principal, hikedRate, currentEmi);

    return (
        <div style={{ display: "grid", gap: 16 }}>
            <div className="card">
                <h3>Floating-Rate EMI &amp; Rate-Saving Check</h3>
                <p className="muted" style={{ marginBottom: 14 }}>
                    Why credit scores matter for SURE Financial: a healthier score can help you get a
                    lower loan rate. Compare your rate with a sample market rate below.
                </p>

                <div className="grid-2">
                    <div>
                        <div className="form-row">
                            <label>Loan Principal (₹)</label>
                            <input
                                type="number"
                                value={principal}
                                onChange={(e) => setPrincipal(Number(e.target.value) || 0)}
                            />
                        </div>
                        <div className="form-row">
                            <label>Remaining Tenure (Years)</label>
                            <input
                                type="number"
                                min="1"
                                max="35"
                                value={years}
                                onChange={(e) => setYears(Number(e.target.value) || 1)}
                            />
                        </div>
                    </div>

                    <div>
                        <div className="form-row">
                            <label>Your Current Rate (% p.a.)</label>
                            <input
                                type="number"
                                step="0.1"
                                value={currentRate}
                                onChange={(e) => setCurrentRate(Number(e.target.value) || 0)}
                            />
                        </div>
                        <div className="form-row">
                            <label>Sample Market Rate (% p.a.)</label>
                            <input
                                type="number"
                                step="0.1"
                                value={marketRate}
                                onChange={(e) => setMarketRate(Number(e.target.value) || 0)}
                            />
                        </div>
                    </div>
                </div>

                <div className="grid-3" style={{ marginTop: 12, marginBottom: 0 }}>
                    <div className="action-item" style={{ marginBottom: 0 }}>
                        <div className="kpi-label">Current EMI</div>
                        <div className="kpi-value">{formatINR(currentEmi)}</div>
                        <div className="muted">at {currentRate.toFixed(1)}%</div>
                    </div>
                    <div className="action-item" style={{ marginBottom: 0 }}>
                        <div className="kpi-label">At Market Rate</div>
                        <div className="kpi-value" style={{ color: "var(--primary)" }}>
                            {formatINR(marketEmi)}
                        </div>
                        <div className="muted">at {marketRate.toFixed(1)}%</div>
                    </div>
                    <div className="action-item" style={{ marginBottom: 0 }}>
                        <div className="kpi-label">Potential Saving</div>
                        <div
                            className="kpi-value"
                            style={{ color: totalSaving > 0 ? "var(--green)" : "var(--muted)" }}
                        >
                            {formatINR(Math.max(0, totalSaving))}
                        </div>
                        <div className="muted">
                            {totalSaving > 0 ? `~${formatINR(monthlySaving)}/month` : "Not overpaying"}
                        </div>
                    </div>
                </div>
            </div>

            <div className="card">
                <h3>If your floating rate increases by +{hikePct.toFixed(2)}% (to {hikedRate.toFixed(2)}%)</h3>
                <input
                    type="range"
                    className="slider"
                    min={0}
                    max={2}
                    step={0.25}
                    value={hikePct}
                    onChange={(e) => setHikePct(Number(e.target.value))}
                />
                <div className="grid-2 spacer-top">
                    <div className="action-item" style={{ marginBottom: 0 }}>
                        <div className="action-title">Option A: Keep tenure at {years} years</div>
                        <p className="muted">
                            New EMI rises to <strong>{formatINR(hikedEmi)}</strong> (+
                            {formatINR(hikedEmi - currentEmi)}/month).
                        </p>
                    </div>
                    <div className="action-item" style={{ marginBottom: 0 }}>
                        <div className="action-title">Option B: Keep EMI at {formatINR(currentEmi)}</div>
                        <p className="muted">
                            {stretchedMonths === null
                                ? "EMI would not even cover the monthly interest."
                                : `Tenure stretches from ${months} months to ${stretchedMonths} months (+${stretchedMonths - months
                                } extra months).`}
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}