# Duenetra — Credit-Health Action Planner (India)

A full-stack prototype built for the **Full Stack Intern Assignment**:
*"Create a solution that helps users improve their credit score."*

> **Disclaimer:** Uses dummy/seeded data only. Duenetra does not connect to CIBIL or any credit bureau and does not predict exact credit score points.

## Tech Stack
- **Frontend:** React + Vite + plain CSS
- **Backend:** FastAPI (Python)
- **Database:** SQLite (`backend/duenetra.db`, auto-created & seeded on startup)

## Features
- **Start Page & Onboarding:** Try 3 seeded Indian demo users (**Riya**, **Arjun**, **Meera**) or add a new user via a working form saved to SQLite.
- **Rule-Based Diagnosis:** Transparent, auditable rules ranking Top 3 actions by priority (`High` / `Medium` / `Low`) with exact ₹ amounts and target dates.
- **Statement-Date Utilisation Slider:** Interactive what-if slider showing how paying ₹X drops reported card utilisation % (green ≤ 30%, amber 31–50%, red > 50%).
- **Action Checklist:** Persistent checklist stored in SQLite.
- **30-Day Dispute Tracker:** Track dummy report disputes against the 30-day resolution window and flag overdue escalations.
- **Learn Hub:** 300–900 scale, approximate factor weights, Do's & Don'ts, Myths vs Facts, Dec 2025 CIBIL stats, and embedded slider.
- **Floating-Rate EMI Calculator:** Compare your rate vs sample market rate and simulate rate hikes (EMI vs tenure impact).

## How to Run Locally (Windows)

### 1. Start the Backend (FastAPI + SQLite)
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install fastapi uvicorn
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

## API Endpoints
- `GET /users` · `POST /users`
- `GET /users/{id}/accounts` · `POST /accounts` · `PUT /accounts/{id}`
- `GET /users/{id}/diagnosis`
- `GET /users/{id}/actions` · `PATCH /actions/{id}`
- `GET /users/{id}/disputes` · `POST /disputes` · `PATCH /disputes/{id}`
