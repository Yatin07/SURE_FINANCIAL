# Duenetra — Credit-Health Action Planner (India)

A full-stack prototype built for the **SURE Financial Full Stack Intern Assignment**:
*"Create a solution that helps users improve their credit score."*

> **Disclaimer:** Uses dummy/seeded data only. Duenetra does not connect to CIBIL or any credit bureau and does not predict exact credit score points.

## Live Links
- **Live Web App (Vercel):** https://sure-financial-duenetra.vercel.app
- **Backend API (Render):** https://sure-financial-163m.onrender.com
- **API Docs (Swagger UI):** https://sure-financial-163m.onrender.com/docs
- **API Status (UptimeRobot):** https://stats.uptimerobot.com/BUmiVwut0X

## Tech Stack
- **Frontend:** React + Vite + plain CSS (warm editorial theme)
- **Backend:** FastAPI (Python) + Pydantic v2 validation
- **Database:** SQLite (`backend/duenetra.db`, 4 relational tables: `users`, `accounts`, `actions`, `disputes` — auto-created & seeded on startup)

## Features
- **Start Page & Onboarding:** Try 3 seeded Indian demo users (**Riya**, **Arjun**, **Meera**) or add a new user via a working form saved to SQLite.
- **Rule-Based Diagnosis (`backend/rules.py`):** 6 transparent, auditable rules ranking Top 3 actions by priority (`High` / `Medium` / `Low`) with exact ₹ amounts and target dates.
- **Statement-Date Utilisation Slider:** Interactive what-if slider showing how paying ₹X drops reported card utilisation % (green ≤ 30%, amber 31–50% demo band, red > 50%).
- **Persistent Action Checklist:** Stored in SQLite and synced live with the rule engine (preserves ticked items and avoids duplicate day-count tasks).
- **30-Day Dispute Tracker:** Track dummy report disputes against the 30-day resolution window and flag overdue escalations.
- **Learn Hub:** 300–900 scale, approximate factor weights (~35% payment history, ~30% utilisation, ~15% credit age, ~10% credit mix, ~10% new applications), Do's & Don'ts, Myths vs Facts, Dec 2025 TransUnion CIBIL stats, and embedded slider.
- **Floating-Rate EMI Calculator:** Compare your rate vs sample market rate and simulate rate hikes (EMI vs tenure impact).

## How to Run Locally (Windows)

### 1. Start the Backend (FastAPI + SQLite)
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload
```
Backend runs at `http://127.0.0.1:8000` (Swagger docs: `http://127.0.0.1:8000/docs`).

### 2. Start the Frontend (React + Vite)
In a second terminal:
```powershell
cd frontend
npm install
npm run dev
```
Frontend runs at `http://localhost:5173`.

## Deployment Notes
- **Backend (Render):** Root directory `backend`, build `pip install -r requirements.txt`, start `uvicorn main:app --host 0.0.0.0 --port $PORT`. SQLite resets on free-tier restarts and automatically re-seeds the 3 demo users.
- **Frontend (Vercel):** Root directory `frontend`, framework `Vite`, env var `VITE_API_URL=https://sure-financial-163m.onrender.com`.

## API Endpoints
- `GET /users` · `POST /users`
- `GET /users/{id}/accounts` · `POST /accounts` · `PUT /accounts/{id}`
- `GET /users/{id}/diagnosis`
- `GET /users/{id}/actions` · `PATCH /actions/{id}`
- `GET /users/{id}/disputes` · `POST /disputes` · `PATCH /disputes/{id}`
