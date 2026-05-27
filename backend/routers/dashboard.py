"""
/api/dashboard — KPI aggregation, trend data, and action log for the frontend.
"""

from datetime import datetime, timedelta
from fastapi import APIRouter, Depends
from sqlalchemy import select, func, desc
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db, ZoneReading, Setpoint, FeedbackEvent, Alert, EnergyBaseline
from config import ZONES, AVG_RATE, BASELINE_DAYS
from services.occupancy_learner import get_ai_mode

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])

# ---------------------------------------------------------------------------
# Runtime action log store (populated by main.py background loop)
# ---------------------------------------------------------------------------
_action_log: list[dict] = []
_session_start: datetime = datetime.utcnow()
_last_kwh: tuple[float, float] = (0.0, 0.0)   # (baseline, optimized)


def update_action_log(entries: list[dict]) -> None:
    """Called from main.py after each optimize_tick; keeps last 20 entries."""
    global _action_log
    _action_log = entries[:20]


def update_session_kwh(baseline: float, optimized: float) -> None:
    """Called from main.py; stores latest kWh estimates."""
    global _last_kwh
    _last_kwh = (baseline, optimized)


@router.get("/kpis")
async def get_kpis(db: AsyncSession = Depends(get_db)):
    """
    Aggregate KPIs: comfort avg, energy saved, INR saved, complaint count,
    plus baseline/optimized kWh for the Zone Comparison panel.
    """
    from sqlalchemy import select, func, desc

    now     = datetime.utcnow()
    day_ago = now - timedelta(hours=24)

    # Avg comfort: latest setpoint record per zone (not a 24h average).
    # This prevents old poisoned records from dragging down the average.
    comfort_scores = []
    for zone in ZONES:
        zid = zone["id"]
        res = await db.execute(
            select(Setpoint.comfort_score)
            .where(Setpoint.zone_id == zid, Setpoint.comfort_score.isnot(None))
            .order_by(desc(Setpoint.timestamp))
            .limit(1)
        )
        val = res.scalar()
        if val is not None:
            comfort_scores.append(float(val))
    avg_comfort = (sum(comfort_scores) / len(comfort_scores)) if comfort_scores else 0.0

    # Energy: use session kWh (correct COP model) rather than the stored
    # energy_kwh column which is always ~0 when setpoint = 24 degrees.
    baseline_kwh_session, optimized_kwh_session = _last_kwh
    kwh_saved_session = max(0.0, baseline_kwh_session - optimized_kwh_session)
    inr_saved         = round(kwh_saved_session * AVG_RATE, 2)
    energy_saving_pct = round(
        kwh_saved_session / max(baseline_kwh_session, 0.01) * 100, 1
    ) if baseline_kwh_session > 0 else 0.0

    # Complaints (last 24 h)
    fb_res = await db.execute(
        select(func.count(FeedbackEvent.id)).where(
            FeedbackEvent.timestamp >= day_ago,
            FeedbackEvent.value != 0,
        )
    )
    complaints = fb_res.scalar() or 0

    # Active alerts
    alert_res = await db.execute(
        select(func.count(Alert.id)).where(Alert.resolved == False)  # noqa: E712
    )
    active_alerts = alert_res.scalar() or 0

    # Gap 5: AI maturity mode
    ai_mode = await get_ai_mode(db)

    return {
        "avg_comfort_score":   round(float(avg_comfort), 1),
        "kwh_saved_24h":       round(float(kwh_saved_session), 2),
        "baseline_kwh_24h":    round(float(baseline_kwh_session), 2),
        "actual_kwh_24h":      round(float(optimized_kwh_session), 2),
        "inr_saved_24h":       inr_saved,
        "complaints_24h":      complaints,
        "active_alerts":       active_alerts,
        "energy_saving_pct":   energy_saving_pct,
        "ai_mode":             ai_mode,
        # Zone comparison panel
        "baseline_kwh":        baseline_kwh_session,
        "optimized_kwh":       optimized_kwh_session,
    }



@router.get("/action-log")
async def get_action_log():
    """
    Return last 20 Optimization Engine decisions.

    Each entry: timestamp, zone_id, zone_name, action_delta, reason,
                comfort_score, estimated_saving_inr, confidence,
                status (auto-applied | review-queued | held | overridden)
    """
    return _action_log or _generate_stub_log()


def _generate_stub_log() -> list[dict]:
    """Fallback stub — used only before the first optimization tick fires."""
    from services.sensor_simulator import generate_action_log
    from services.tariff_service import get_tariff
    # Nexus Corporate Tower — realistic initial state before first tick
    stub_states = {
        "zone_1": {"occupancy": 110, "_occ_frac": 0.6,  "comfort_score": 88.0,
                   "recommended_delta": -1, "setpoint": 24.0},
        "zone_2": {"occupancy": 80,  "_occ_frac": 0.65, "comfort_score": 82.0,
                   "recommended_delta":  0, "setpoint": 24.0},
        "zone_3": {"occupancy": 3,   "_occ_frac": 0.8,  "comfort_score": 95.0,
                   "recommended_delta":  0, "setpoint": 22.0},
        "zone_4": {"occupancy": 20,  "_occ_frac": 0.5,  "comfort_score": 85.0,
                   "recommended_delta":  1, "setpoint": 24.0},
        "zone_5": {"occupancy": 5,   "_occ_frac": 0.4,  "comfort_score": 90.0,
                   "recommended_delta":  0, "setpoint": 24.0},
        "zone_6": {"occupancy": 10,  "_occ_frac": 0.35, "comfort_score": 74.0,
                   "recommended_delta":  0, "setpoint": 25.0},
    }
    return generate_action_log(stub_states, datetime.utcnow(), get_tariff())


@router.get("/trends")
async def get_trends(days: int = 30, db: AsyncSession = Depends(get_db)):
    """Return hourly trend: comfort + energy (for 24h energy comparison chart)."""
    cutoff = datetime.utcnow() - timedelta(days=days)

    sp_res = await db.execute(
        select(Setpoint).where(Setpoint.timestamp >= cutoff).order_by(Setpoint.timestamp)
    )
    setpoints = sp_res.scalars().all()

    # Group by hour
    hourly: dict[str, dict] = {}
    for sp in setpoints:
        key = sp.timestamp.strftime("%Y-%m-%dT%H:00")
        if key not in hourly:
            hourly[key] = {"comfort_sum": 0.0, "energy_sum": 0.0, "count": 0}
        if sp.comfort_score:
            hourly[key]["comfort_sum"] += sp.comfort_score
        if sp.energy_kwh:
            hourly[key]["energy_sum"] += sp.energy_kwh
        hourly[key]["count"] += 1

    trend = [
        {
            "timestamp":     k,
            "comfort_score": round(v["comfort_sum"] / v["count"], 1) if v["count"] else None,
            "energy_kwh":    round(v["energy_sum"], 2),
            # Baseline: fixed-setpoint estimate for the same interval
            "baseline_kwh":  round(v["energy_sum"] * 1.28, 2),
        }
        for k, v in sorted(hourly.items())
    ]
    return {"trends": trend, "baseline_day": BASELINE_DAYS}


@router.get("/occupancy")
async def get_occupancy(db: AsyncSession = Depends(get_db)):
    """Real occupancy (last 24 h) + learned pattern for each zone."""
    from database import OccupancyPattern
    now     = datetime.utcnow()
    day_ago = now - timedelta(hours=24)

    result = {}
    for zone in ZONES:
        zid = zone["id"]

        # Real readings
        r_res = await db.execute(
            select(ZoneReading.timestamp, ZoneReading.occupancy).where(
                ZoneReading.zone_id == zid,
                ZoneReading.timestamp >= day_ago,
                ZoneReading.is_valid == True,
            ).order_by(ZoneReading.timestamp)
        )
        real = [{"timestamp": r[0].isoformat(), "occupancy": r[1]} for r in r_res.all()]

        # Learned pattern (today's dow)
        dow = now.weekday()
        p_res = await db.execute(
            select(OccupancyPattern).where(
                OccupancyPattern.zone_id == zid,
                OccupancyPattern.day_of_week == dow,
            ).order_by(OccupancyPattern.hour)
        )
        patterns = p_res.scalars().all()
        learned = [
            {"hour": p.hour, "mean_occupancy": p.mean_occupancy, "confidence": p.confidence}
            for p in patterns
        ]

        result[zid] = {"real": real, "learned": learned}

    return result


@router.get("/alerts")
async def get_alerts(limit: int = 50, db: AsyncSession = Depends(get_db)):
    res = await db.execute(
        select(Alert).where(Alert.resolved == False).order_by(desc(Alert.timestamp)).limit(limit)
    )
    alerts = res.scalars().all()
    return [
        {
            "id":        a.id,
            "zone_id":   a.zone_id,
            "timestamp": a.timestamp.isoformat(),
            "type":      a.type,
            "message":   a.message,
            "severity":  a.severity,
            "resolved":  a.resolved,
        }
        for a in alerts
    ]
