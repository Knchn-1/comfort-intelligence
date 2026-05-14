"""
/api/zones — current zone state and manual setpoint override.
"""
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db, ZoneReading, Setpoint, FeedbackEvent
from config import ZONES, SETPOINT_MIN, SETPOINT_MAX

router = APIRouter(prefix="/api/zones", tags=["zones"])

# ---------------------------------------------------------------------------
# Gap 6: Anomaly injection for demo mode
# ---------------------------------------------------------------------------
_inject_anomaly: set[str] = set()   # zone_ids to break on next tick


def pop_injected_anomalies() -> set[str]:
    """Called by main.py sensor_tick to consume the injection queue."""
    global _inject_anomaly
    result = _inject_anomaly.copy()
    _inject_anomaly = set()
    return result


class SetpointOverride(BaseModel):
    setpoint: float


@router.get("")
async def list_zones(db: AsyncSession = Depends(get_db)):
    """Return all zones with their latest reading and setpoint."""
    results = []
    for zone in ZONES:
        zid = zone["id"]

        # Latest reading
        r = await db.execute(
            select(ZoneReading)
            .where(ZoneReading.zone_id == zid)
            .order_by(desc(ZoneReading.timestamp))
            .limit(1)
        )
        reading = r.scalar_one_or_none()

        # Latest setpoint
        s = await db.execute(
            select(Setpoint)
            .where(Setpoint.zone_id == zid)
            .order_by(desc(Setpoint.timestamp))
            .limit(1)
        )
        sp = s.scalar_one_or_none()

        # Recent feedback (last 2 h)
        cutoff = datetime.utcnow() - timedelta(hours=2)
        fb_res = await db.execute(
            select(FeedbackEvent).where(
                FeedbackEvent.zone_id == zid,
                FeedbackEvent.timestamp >= cutoff,
            )
        )
        feedbacks = fb_res.scalars().all()
        fb_counts = {-1: 0, 0: 0, 1: 0}
        for fb in feedbacks:
            fb_counts[fb.value] = fb_counts.get(fb.value, 0) + 1

        results.append({
            "id":            zid,
            "name":          zone["name"],
            "type":          zone["type"],
            "area_m2":       zone["area_m2"],
            "capacity":      zone["capacity"],
            "zone_temp":     reading.zone_temp   if reading else None,
            "humidity":      reading.humidity    if reading else None,
            "co2":           reading.co2         if reading else None,
            "occupancy":     reading.occupancy   if reading else 0,
            "outdoor_temp":  reading.outdoor_temp if reading else None,
            "is_valid":      reading.is_valid    if reading else True,
            "timestamp":     reading.timestamp.isoformat() if reading else None,
            "setpoint":      sp.setpoint         if sp else 24.0,
            "comfort_score": sp.comfort_score    if sp else None,
            "confidence":    0.85,  # In prototype, confidence is high if model is loaded
            "energy_kwh":    sp.energy_kwh       if sp else 0.0,
            "recommended_delta": sp.recommended_delta if sp else 0,
            "setpoint_source":   sp.source       if sp else "default",
            "feedback":      fb_counts,
        })
    return results


@router.get("/{zone_id}")
async def get_zone(zone_id: str, db: AsyncSession = Depends(get_db)):
    zone_cfg = next((z for z in ZONES if z["id"] == zone_id), None)
    if not zone_cfg:
        raise HTTPException(status_code=404, detail=f"Zone {zone_id} not found")

    readings_res = await db.execute(
        select(ZoneReading)
        .where(ZoneReading.zone_id == zone_id)
        .order_by(desc(ZoneReading.timestamp))
        .limit(48)   # last 12 hours
    )
    readings = readings_res.scalars().all()

    return {
        "zone":    zone_cfg,
        "history": [
            {
                "timestamp": r.timestamp.isoformat(),
                "zone_temp": r.zone_temp,
                "humidity":  r.humidity,
                "co2":       r.co2,
                "occupancy": r.occupancy,
                "is_valid":  r.is_valid,
            }
            for r in reversed(readings)
        ],
    }


@router.post("/{zone_id}/setpoint")
async def override_setpoint(
    zone_id: str,
    body:    SetpointOverride,
    db:      AsyncSession = Depends(get_db),
):
    if not any(z["id"] == zone_id for z in ZONES):
        raise HTTPException(status_code=404, detail=f"Zone {zone_id} not found")
    if not (SETPOINT_MIN <= body.setpoint <= SETPOINT_MAX):
        raise HTTPException(
            status_code=422,
            detail=f"Setpoint must be between {SETPOINT_MIN}°C and {SETPOINT_MAX}°C",
        )

    sp = Setpoint(
        zone_id  = zone_id,
        setpoint = body.setpoint,
        source   = "manual",
    )
    db.add(sp)
    await db.commit()
    return {"status": "ok", "zone_id": zone_id, "setpoint": body.setpoint}


@router.post("/{zone_id}/break")
async def break_sensor(zone_id: str):
    """Inject a bad sensor reading (85°C) for the next tick — demo mode only."""
    if not any(z["id"] == zone_id for z in ZONES):
        raise HTTPException(status_code=404, detail=f"Zone {zone_id} not found")
    _inject_anomaly.add(zone_id)
    return {"status": "ok", "zone_id": zone_id, "message": "Anomaly injection queued for next tick."}
