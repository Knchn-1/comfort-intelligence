"""
Comfort Intelligence — FastAPI Application Entry Point

Background tasks (run every N simulated seconds):
  - sensor_tick    : generates one 15-min reading per zone
  - optimize_tick  : runs RL optimizer → updates setpoints
  - weather_tick   : refreshes outdoor conditions (every 60 s)
  - pattern_tick   : re-trains occupancy patterns (once per day)

WebSocket /ws/live: pushes current zone state every 5 s to all subscribers.
"""

import asyncio
import json
import logging
import sys
import os
from contextlib import asynccontextmanager
from datetime import datetime

import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

# Ensure backend/ is on the path when running from any CWD
sys.path.insert(0, os.path.dirname(__file__))

from config import ZONES, ZONE_IDS, settings, ALWAYS_ON_ZONE_TYPES, HEAT_WAVE_COOLING_HEADROOM
from config import OCCUPANCY_TREND_THRESHOLD, CO2_RATE_THRESHOLD_PPM, CONFLICT_THRESHOLD
from database import init_db, AsyncSessionLocal, ZoneReading, Setpoint, Alert, EnergyBaseline
from services.sensor_simulator import simulate_zone_reading, mock_outdoor_temp
from services.weather_service import get_weather
from services.tariff_service import get_tariff
from services.occupancy_learner import should_precondition
from models.comfort_model import predict_comfort
from models.rl_optimizer import get_setpoint_delta
from models.anomaly_detector import (
    check_reading, check_feedback_conflict, check_confidence_gate
)
from services.sensor_simulator import generate_action_log, estimate_session_kwh
from routers.dashboard import update_action_log, update_session_kwh
import routers.zones     as zones_router
import routers.dashboard as dashboard_router
import routers.feedback  as feedback_router
import routers.config    as config_router
from routers.zones import pop_injected_anomalies

log = logging.getLogger("comfort_intelligence")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

# ---------------------------------------------------------------------------
# Shared runtime state
# ---------------------------------------------------------------------------

_zone_state: dict[str, dict] = {}      # latest zone snapshot for WebSocket broadcast
_last_setpoints: dict[str, float] = {z["id"]: 24.0 for z in ZONES}
_last_deltas:    dict[str, int]   = {z["id"]:  0   for z in ZONES}
_prev_co2:       dict[str, float | None] = {z["id"]: None for z in ZONES}
_sim_day:        int = 1
_ws_clients:     list[WebSocket] = []
_weather_cache:  dict = {}
_sim_tick:       int = 0

def get_virtual_time() -> datetime:
    """Returns a fast-forwarded simulated time for the demo. 
    Starts at 10:00 AM local time today and advances 15 mins per tick."""
    from datetime import timedelta
    # Start at 10:00 AM local time (IST)
    base_dt = datetime.now().replace(hour=10, minute=0, second=0, microsecond=0)
    return base_dt + timedelta(minutes=15 * _sim_tick)


# ---------------------------------------------------------------------------
# Background tasks
# ---------------------------------------------------------------------------

async def sensor_tick():
    """Generate one 15-min reading per zone and persist to DB."""
    global _sim_day, _prev_co2, _sim_tick
    _sim_tick += 1
    sim_dt      = get_virtual_time()
    weather     = _weather_cache or get_weather(sim_dt)
    outdoor_t   = weather["outdoor_temp"]
    is_heat_wave= weather["is_heat_wave"]
    injected_zones = pop_injected_anomalies()

    async with AsyncSessionLocal() as db:
        for zone in ZONES:
            zid = zone["id"]
            reading = simulate_zone_reading(
                zone, sim_dt, outdoor_t,
                prev_co2=_prev_co2[zid],
                sim_day=_sim_day,
            )

            # Gap 6: inject anomaly if queued for this zone
            if zid in injected_zones:
                reading["zone_temp"] = 85.0
                reading["is_valid"]  = False
                log.warning("[DEMO] Injected anomaly in %s: temp=85°C", zid)

            # Anomaly checks
            anom = check_reading(
                zid,
                reading["zone_temp"], reading["humidity"],
                reading["co2"], reading["occupancy"],
                _prev_co2[zid], reading["is_valid"],
            )
            
            if not anom.is_anomaly:
                from sqlalchemy import update
                await db.execute(
                    update(Alert)
                    .where(Alert.zone_id == zid)
                    .where(Alert.resolved == False)
                    .values(resolved=True)
                )

            for alert in anom.alerts:
                db.add(Alert(zone_id=zid, **alert))

            # Persist reading (use last valid if bad sensor)
            effective_temp = (
                reading["zone_temp"] if reading["is_valid"]
                else (_zone_state.get(zid, {}).get("zone_temp") or reading["zone_temp"])
            )

            db.add(ZoneReading(
                zone_id     = zid,
                timestamp   = sim_dt,
                zone_temp   = effective_temp,
                humidity    = reading["humidity"],
                co2         = reading["co2"],
                occupancy   = reading["occupancy"],
                outdoor_temp= outdoor_t,
                is_valid    = reading["is_valid"],
            ))
            _prev_co2[zid] = reading["co2"]

            # Update live state
            _zone_state[zid] = {
                **reading,
                "zone_temp":    effective_temp,
                "outdoor_temp": outdoor_t,
                "is_heat_wave": is_heat_wave,
            }

        await db.commit()
    _sim_day += 1


async def update_dashboard_state():
    """Refresh action log and session kWh after each optimize tick."""
    from services.tariff_service import get_tariff as _get_tariff
    sim_dt = get_virtual_time()
    tariff = _get_tariff(sim_dt)
    entries = generate_action_log(_zone_state, sim_dt, tariff)
    update_action_log(entries)

    # Accumulate session elapsed hours (each tick = 15 simulated minutes)
    hours_elapsed = _sim_tick * 15 / 60
    baseline, optimized = estimate_session_kwh(_zone_state, hours_elapsed)
    update_session_kwh(baseline, optimized)


async def optimize_tick():
    """Run comfort model + RL optimizer for each zone; persist setpoints."""
    sim_dt  = get_virtual_time()
    tariff  = get_tariff(sim_dt)

    async with AsyncSessionLocal() as db:
        for zone in ZONES:
            zid   = zone["id"]
            state = _zone_state.get(zid)
            if state is None:
                continue

            zone_temp   = state["zone_temp"]
            occupancy   = state["occupancy"]
            occ_frac    = state.get("_occ_frac", 0)
            occ_density = occupancy / max(zone["area_m2"], 1)
            humidity    = state["humidity"]
            outdoor_t   = state["outdoor_temp"]
            prev_co2    = state.get("_prev_co2")
            current_co2 = state["co2"]
            co2_rate    = (current_co2 - prev_co2) if prev_co2 else 0.0
            is_heat_wave= state.get("is_heat_wave", False)

            # Occupancy trend (simplified: compare to 2 intervals ago)
            occ_trend = occ_frac * 0.2   # placeholder; real: compare DB rows

            # Edge-case flags
            is_empty   = occupancy == 0 and zone["type"] not in ALWAYS_ON_ZONE_TYPES
            is_spike   = occ_trend > OCCUPANCY_TREND_THRESHOLD

            # Pre-conditioning trigger
            precond = await should_precondition(
                db, zid, sim_dt, occ_trend, co2_rate
            )

            # Comfort prediction
            comfort_score, confidence = predict_comfort(
                zone_temp, humidity, occ_density, month=sim_dt.month
            )

            # Confidence gate check
            conf_check = check_confidence_gate(zid, confidence)
            for alert in conf_check.alerts:
                db.add(Alert(zone_id=zid, **alert))

            # Get RL setpoint delta
            current_sp = _last_setpoints[zid]
            delta_info = get_setpoint_delta(
                zone_temp       = zone_temp,
                setpoint        = current_sp,
                occupancy       = occupancy,
                occupancy_trend = occ_trend,
                outdoor_temp    = outdoor_t,
                comfort_score   = comfort_score,
                hour            = sim_dt.hour,
                dow             = sim_dt.weekday(),
                energy_rate     = tariff["rate"],
                is_empty        = is_empty,
                is_spike        = is_spike,
                is_heat_wave    = is_heat_wave,
                is_peak         = tariff["is_peak"],
                conflict_feedback = False,  # checked separately via feedback router
                confidence      = confidence,
                last_delta      = _last_deltas[zid],
            )

            if delta_info["auto_apply"] and delta_info["delta"] is not None:
                new_sp = float(min(28.0, max(18.0, current_sp + delta_info["delta"])))
                _last_setpoints[zid] = new_sp
                _last_deltas[zid]    = delta_info["delta"]

                # Simple energy estimate: kWh ~ |setpoint - neutral| × area × 0.05
                energy_kwh = abs(new_sp - 24.0) * zone["area_m2"] * 0.05 / 1000

                db.add(Setpoint(
                    zone_id          = zid,
                    setpoint         = new_sp,
                    comfort_score    = round(comfort_score, 1),
                    energy_kwh       = round(energy_kwh, 4),
                    recommended_delta= delta_info["delta"],
                    source           = "ai",
                ))

                # Update live state
                _zone_state[zid]["setpoint"]      = new_sp
                _zone_state[zid]["comfort_score"] = comfort_score

            # Baseline (first 7 days, record raw energy; later comparison)
            # Simple: always record — the dashboard queries avg over first 7 days as baseline
            # (no separate mode switch needed for the prototype)

        await db.commit()

    # Refresh dashboard state (action log + kWh session totals)
    await update_dashboard_state()


async def weather_tick():
    global _weather_cache
    _weather_cache = get_weather(get_virtual_time())


async def run_background_loop():
    """Main loop: runs sensor → optimize → broadcast on a fixed interval."""
    last_weather_update = 0
    last_pattern_update = 0
    tick = 0

    while True:
        try:
            await sensor_tick()
            await optimize_tick()

            # Weather: every 60 s
            if tick % 6 == 0:
                await weather_tick()

            # Occupancy patterns: every 24 h simulated (288 ticks × 10 s = 2880 s = 48 min demo)
            if tick % 288 == 0 and tick > 0:
                async with AsyncSessionLocal() as db:
                    from services.occupancy_learner import update_patterns
                    await update_patterns(db)

            # Build a config lookup keyed by zone_id
            _zone_cfg = {z["id"]: z for z in ZONES}

            # Broadcast via WebSocket — enrich each zone state with config (name, area_m2, etc.)
            enriched_zones = []
            for zid, state in _zone_state.items():
                cfg = _zone_cfg.get(zid, {})
                enriched_zones.append({
                    **state,
                    "id":       zid,
                    "name":     cfg.get("name", zid),
                    "type":     cfg.get("type", "office"),
                    "area_m2":  cfg.get("area_m2", 100),
                    "capacity": cfg.get("capacity", 10),
                })

            payload = json.dumps({
                "zones":     enriched_zones,
                "tariff":    get_tariff(get_virtual_time()),
                "weather":   _weather_cache,
                "timestamp": get_virtual_time().isoformat(),
            }, default=str)
            dead = []
            for ws in _ws_clients:
                try:
                    await ws.send_text(payload)
                except Exception:
                    dead.append(ws)
            for ws in dead:
                _ws_clients.remove(ws)

        except Exception as exc:
            log.error("Background loop error: %s", exc, exc_info=True)

        tick += 1
        await asyncio.sleep(settings.simulation_speed_seconds)


# ---------------------------------------------------------------------------
# App lifecycle
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    asyncio.create_task(run_background_loop())
    log.info(
        "Comfort Intelligence v1.0 | Zones: %d | Mode: SIMULATION | "
        "Optimization engine: loaded from checkpoint | "
        "Comfort model: ASHRAE-trained LightGBM | Safety layer: active",
        len(ZONES),
    )
    yield
    log.info("Shutting down.")


# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------

app = FastAPI(
    title       = "Comfort Intelligence API",
    description = "AI-Powered HVAC Optimization System",
    version     = "1.0.0",
    lifespan    = lifespan,
)

# CORS — local dev origins are always allowed. Deployed origins come from the
# comma-separated ALLOWED_ORIGINS env var; any *.onrender.com host is allowed
# so a Render blueprint works without extra configuration.
_extra_origins = [o.strip().rstrip("/") for o in settings.allowed_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins      = ["http://localhost:5173", "http://127.0.0.1:5173"] + _extra_origins,
    allow_origin_regex = r"https://[a-zA-Z0-9-]+\.onrender\.com",
    allow_credentials  = True,
    allow_methods      = ["*"],
    allow_headers      = ["*"],
)

app.include_router(zones_router.router)
app.include_router(dashboard_router.router)
app.include_router(feedback_router.router)
app.include_router(config_router.router)

# Serve model artifacts (training curves, etc.) as static files
_artifacts_dir = os.path.join(os.path.dirname(__file__), "artifacts")
if os.path.isdir(_artifacts_dir):
    app.mount("/artifacts", StaticFiles(directory=_artifacts_dir), name="artifacts")


@app.get("/")
async def root():
    return {"message": "Comfort Intelligence API", "docs": "/docs"}


@app.websocket("/ws/live")
async def websocket_live(ws: WebSocket):
    await ws.accept()
    _ws_clients.append(ws)
    log.info("WebSocket client connected (total: %d)", len(_ws_clients))
    try:
        while True:
            await ws.receive_text()   # keep-alive ping
    except WebSocketDisconnect:
        if ws in _ws_clients:
            _ws_clients.remove(ws)
        log.info("WebSocket client disconnected (total: %d)", len(_ws_clients))


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=False)
