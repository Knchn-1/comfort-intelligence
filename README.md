# Comfort Intelligence
### AI-Powered HVAC Optimization System

> **Occupant comfort maintained. HVAC energy reduced. No calendar. No schedule.**

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Frontend (React + Vite)                  │
│  ZoneHeatmap · EnergyTracker · ActionLog · OccupancyChart   │
│  AlertFeed · SetpointCard · TradeoffSlider · ComparisonPanel│
└──────────────────────────┬──────────────────────────────────┘
                           │ WebSocket /ws/live + REST /api
┌──────────────────────────▼──────────────────────────────────┐
│                   FastAPI Backend                            │
│  Background loop: sensor tick → optimize → WS broadcast     │
├──────────────┬────────────────┬──────────────────────────────┤
│  LightGBM    │  Optimization  │  Safety Layer                │
│  Comfort     │  Engine (PPO)  │  (rule-based bounds +        │
│  Model       │  SB3           │   stale-setpoint detection)  │
├──────────────┴────────────────┴──────────────────────────────┤
│  Building Simulator · Weather (mock) · Tariff · Occupancy Learner │
├──────────────────────────────────────────────────────────────┤
│  SQLite (SQLAlchemy async) → PostgreSQL+TimescaleDB (prod)   │
└──────────────────────────────────────────────────────────────┘
```

## Quick Start

```powershell
cd d:\Projects1\comfort-intelligence
.\start.ps1
```

The launcher will:
1. Create a Python virtual environment
2. Install all backend dependencies
3. Train the LightGBM comfort model (~2 min, one-time)
4. Train the Optimization Engine (~5–10 min, one-time)
5. Start FastAPI on `localhost:8000`
6. Start Vite dev server on `localhost:5173`
7. Open the dashboard in your browser

## Manual Setup

### Backend

```powershell
cd backend
python -m venv venv
venv\Scripts\pip install -r requirements.txt
copy .env.example .env      # edit GROQ_API_KEY if needed
python train\train_comfort.py
python train\train_rl.py
venv\Scripts\uvicorn main:app --reload
```

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

## Configuration (`.env`)

| Variable | Description | Default |
|----------|-------------|---------|
| `OPENWEATHER_API_KEY` | (optional) real weather; leave blank for mock | blank |
| `SIMULATION_SPEED_SECONDS` | Real seconds per simulated 15-min tick | 10 |

## AI Engine

| Component | Tech | Purpose |
|-----------|------|---------|
| Comfort Model | LightGBM | PMV → Comfort Score 0–100 |
| Optimization Engine | PPO (SB3) | Setpoint delta {−2,−1,0,+1,+2}°C |
| Safety Layer | Rule-based bounds + stale-setpoint detection | Hard limits + fault detection |
| Occupancy Learner | Rolling 30-day stats | Self-learned peak patterns |

## KPI Targets

| Metric | Without AI | With AI |
|--------|-----------|---------| 
| HVAC energy | 100% baseline | Projected 20–28% reduction (simulation-estimated) |
| Comfort score | 52 / 100 | Target ≥ 80 / 100 |
| Daily complaints | 12–18 | Target < 4 |
| Monthly savings / floor | ₹0 | Est. ₹4,000–6,000 (tariff-model projected) |

> **Note:** KPIs are simulation-projected baselines. Empirical validation requires
> 60–90 days of live deployment with sub-metered HVAC data.

## Edge Cases Handled

- **Empty zone**: hold mode ±4°C — never full shutdown (hospital-safe)
- **Occupancy spike**: >20% rise → immediate reactive adjustment
- **CO₂ leads PIR**: rising CO₂ with static PIR → treated as occupied
- **Peak tariff**: energy weight auto-increases 30%
- **Heat wave** (>38°C outdoor): +1°C cooling headroom pre-emptively
- **Conflicting feedback**: >30% cold + >30% hot → hold + zone-split flag
- **24×7 zones**: hospital ICU / hotel lobby never enter energy-save mode
- **Bad sensor data**: fallback to last valid reading, alert flagged
- **Cold start** (new building): ASHRAE defaults + exploration mode for 7 days

## Architecture Decisions

### a) Why LightGBM over a neural network for comfort scoring
LightGBM is interpretable, fast at inference, and appropriate for structured tabular
sensor data (temperature, humidity, occupancy density, season). Neural networks offer
no meaningful accuracy advantage on this dataset size and add unnecessary black-box
complexity for a safety-critical application.

### b) Why the occupancy learner uses rolling statistics, not ML
Occupancy patterns repeat weekly with low variance. A 30-day rolling mean with
day-of-week binning captures this accurately without overfitting risk, and it is
trivially explainable to facility managers.

### c) Why reinforcement learning, and its limitations
PPO enables model-free optimization across building types without requiring a precise
thermal model (unlike Model Predictive Control, which requires expensive white-box
system identification per building). This makes the approach horizontally scalable to
retrofit existing buildings.

**Limitation:** The current implementation is simulation-validated using a simplified
RC-circuit thermal model. Production deployment would use Constrained Policy
Optimisation (CPO) with hard safety bounds and human-in-the-loop override for the
first 30 days. The Safety Layer provides deterministic fallback bounds regardless
of the agent's output.

### d) Why no schedule dependency
Schedule-based HVAC fails when meetings cancel, occupancy spikes unexpectedly, or
weather deviates from seasonal norms. This system responds to real sensor state —
temperature, CO₂, PIR, occupancy density — not calendar assumptions.

## Dataset

ASHRAE Global Thermal Comfort Database II v2.1 — 109,033 field measurements.  
Source: https://datadryad.org/stash/dataset/doi:10.6078/D1F671

## License

MIT
