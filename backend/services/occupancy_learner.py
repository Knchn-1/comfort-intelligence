"""
Occupancy pattern learner.

Reads the last 30 days of ZoneReading rows and builds a
(zone_id, day_of_week, hour) → (mean_occupancy, confidence) lookup.

Confidence formula:
  n_samples = number of 15-min readings in that (dow, hour) bucket
  confidence = min(1.0, n_samples / TARGET_SAMPLES_PER_BUCKET)
  TARGET_SAMPLES_PER_BUCKET = 4 readings/hour × 30 days = 120

Cold-start: if total readings < 7 days × 24 h × 4 intervals = 672,
  all predictions return (None, 0.0) and the RL agent runs in
  exploration mode.
"""

import logging
from collections import defaultdict
from datetime import datetime, timedelta

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from database import ZoneReading, OccupancyPattern
from config import ZONE_IDS, CONFIDENCE_GATE, COLD_START_DAYS, CO2_RATE_THRESHOLD_PPM

log = logging.getLogger(__name__)

ROLLING_DAYS            = 30
TARGET_SAMPLES_PER_SLOT = 4 * ROLLING_DAYS     # = 120
COLD_START_MIN_READINGS = 4 * 24 * COLD_START_DAYS  # per zone
LEARNING_MIN_READINGS   = 4 * 24 * ROLLING_DAYS     # per zone


# ---------------------------------------------------------------------------
# Gap 5: AI maturity mode
# ---------------------------------------------------------------------------

async def get_ai_mode(db: AsyncSession) -> str:
    """
    Returns the current AI maturity mode:
      'Reactive'  — < 7 days of data, no pre-conditioning
      'Learning'  — 7–30 days, low-confidence patterns
      'Optimized' — 30+ days, full pattern-based pre-conditioning
    """
    # Count total valid readings across all zones
    result = await db.execute(
        select(func.count(ZoneReading.id)).where(ZoneReading.is_valid == True)
    )
    total_readings = result.scalar() or 0

    # Compare against thresholds (per-zone × number of zones)
    n_zones = len(ZONE_IDS) or 1
    readings_per_zone = total_readings / n_zones

    if readings_per_zone < COLD_START_MIN_READINGS:
        return "Reactive"
    elif readings_per_zone < LEARNING_MIN_READINGS:
        return "Learning"
    else:
        return "Optimized"


# ---------------------------------------------------------------------------
# Learn patterns from DB
# ---------------------------------------------------------------------------

async def update_patterns(db: AsyncSession) -> None:
    """
    Called once per day (or on demand).
    Aggregates recent readings → upserts OccupancyPattern rows.
    """
    cutoff = datetime.utcnow() - timedelta(days=ROLLING_DAYS)

    for zone_id in ZONE_IDS:
        result = await db.execute(
            select(ZoneReading).where(
                ZoneReading.zone_id == zone_id,
                ZoneReading.timestamp >= cutoff,
                ZoneReading.is_valid == True,
            )
        )
        rows = result.scalars().all()

        if not rows:
            continue

        # Check cold-start
        if len(rows) < COLD_START_MIN_READINGS:
            log.info("Zone %s in cold-start mode (%d readings)", zone_id, len(rows))
            continue

        # Aggregate by (dow, hour)
        buckets: dict[tuple, list] = defaultdict(list)
        for r in rows:
            dow  = r.timestamp.weekday()
            hour = r.timestamp.hour
            buckets[(dow, hour)].append(r.occupancy)

        for (dow, hour), values in buckets.items():
            mean_occ   = sum(values) / len(values)
            confidence = min(1.0, len(values) / TARGET_SAMPLES_PER_SLOT)

            # Upsert
            existing = await db.execute(
                select(OccupancyPattern).where(
                    OccupancyPattern.zone_id     == zone_id,
                    OccupancyPattern.day_of_week == dow,
                    OccupancyPattern.hour        == hour,
                )
            )
            pattern = existing.scalar_one_or_none()
            if pattern:
                pattern.mean_occupancy = round(mean_occ, 2)
                pattern.confidence     = round(confidence, 3)
                pattern.updated_at     = datetime.utcnow()
            else:
                db.add(OccupancyPattern(
                    zone_id       = zone_id,
                    day_of_week   = dow,
                    hour          = hour,
                    mean_occupancy= round(mean_occ, 2),
                    confidence    = round(confidence, 3),
                ))

    await db.commit()
    log.info("Occupancy patterns updated for all zones.")


# ---------------------------------------------------------------------------
# Query learned pattern
# ---------------------------------------------------------------------------

async def predict_occupancy(
    db: AsyncSession,
    zone_id: str,
    hour: int,
    dow: int,
) -> tuple[float | None, float]:
    """
    Returns (predicted_occupancy, confidence).
    If cold-start or no data → (None, 0.0).
    If confidence < CONFIDENCE_GATE → treat as unknown.
    """
    result = await db.execute(
        select(OccupancyPattern).where(
            OccupancyPattern.zone_id     == zone_id,
            OccupancyPattern.day_of_week == dow,
            OccupancyPattern.hour        == hour,
        )
    )
    pattern = result.scalar_one_or_none()
    if pattern is None:
        return None, 0.0
    return pattern.mean_occupancy, pattern.confidence


# ---------------------------------------------------------------------------
# Pre-conditioning trigger
# ---------------------------------------------------------------------------

async def should_precondition(
    db: AsyncSession,
    zone_id: str,
    current_dt: datetime,
    occupancy_trend: float,
    co2_rate: float,
    co2_rate_threshold: float = CO2_RATE_THRESHOLD_PPM,
    occupancy_trend_threshold: float = 0.20,
) -> bool:
    """
    Returns True if the zone should begin pre-conditioning now.

    Triggers if ANY of:
      1. occupancy_trend (Δ over last 2 intervals) > 20%
      2. CO₂ rate of change > threshold
      3. Next hour's learned pattern has confidence > 70%

    In 'Reactive' mode (< 7 days of data), pre-conditioning is disabled.
    """
    # Gap 5: disable pre-conditioning in reactive mode
    mode = await get_ai_mode(db)
    if mode == "Reactive":
        return False

    # Trigger 1: real-time trend
    if occupancy_trend > occupancy_trend_threshold:
        return True

    # Trigger 2: CO₂ leading signal
    if co2_rate > co2_rate_threshold:
        return True

    # Trigger 3: learned pattern for the NEXT hour
    next_hour = (current_dt.hour + 1) % 24
    dow       = current_dt.weekday()
    predicted, confidence = await predict_occupancy(db, zone_id, next_hour, dow)
    if predicted is not None and confidence >= CONFIDENCE_GATE:
        return True

    return False
