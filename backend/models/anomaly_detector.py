"""
Rule-based anomaly detector.

Checks (in order):
  1. Physical bounds — sensor value outside valid range
  2. Stale setpoint — zone not responding within 30 min
  3. CO₂/PIR mismatch — rising CO₂ with static PIR (hidden occupancy)
  4. Conflicting feedback — >30% Too-Cold AND >30% Too-Hot simultaneously
  5. AI confidence gate — if model confidence < 70%, queue for human review
"""

import logging
from datetime import datetime, timedelta
from dataclasses import dataclass, field

from config import (
    TEMP_MIN, TEMP_MAX, HUM_MIN, HUM_MAX, CO2_MIN, CO2_MAX,
    SETPOINT_RESPONSE_TIMEOUT_MIN, CONFIDENCE_GATE, CONFLICT_THRESHOLD,
    CO2_RATE_THRESHOLD_PPM,
)

log = logging.getLogger(__name__)


@dataclass
class AnomalyResult:
    is_anomaly:   bool        = False
    alerts:       list[dict]  = field(default_factory=list)
    fallback:     bool        = False     # True → revert to last-known setpoint
    review_flag:  bool        = False     # True → queue for human review


def check_reading(
    zone_id: str,
    zone_temp: float,
    humidity: float,
    co2: float,
    occupancy: int,
    prev_co2: float | None,
    is_valid_sensor: bool,
) -> AnomalyResult:
    """Physical-bounds and CO₂/PIR mismatch check."""
    result = AnomalyResult()

    if not is_valid_sensor:
        result.is_anomaly = True
        result.fallback   = True
        result.alerts.append({
            "type":     "anomaly",
            "message":  f"[{zone_id}] Bad sensor data — using last valid reading.",
            "severity": "warning",
        })
        return result

    # Bounds
    issues = []
    if not (TEMP_MIN <= zone_temp <= TEMP_MAX):
        issues.append(f"temp={zone_temp}°C out of range [{TEMP_MIN},{TEMP_MAX}]")
    if not (HUM_MIN <= humidity <= HUM_MAX):
        issues.append(f"humidity={humidity}% out of range [{HUM_MIN},{HUM_MAX}]")
    if not (CO2_MIN <= co2 <= CO2_MAX):
        issues.append(f"CO₂={co2}ppm out of range [{CO2_MIN},{CO2_MAX}]")

    if issues:
        result.is_anomaly = True
        result.fallback   = True
        for issue in issues:
            result.alerts.append({
                "type":     "anomaly",
                "message":  f"[{zone_id}] Sensor out-of-bounds: {issue}",
                "severity": "critical",
            })

    # CO₂ leads PIR — treat as occupied even if PIR=0
    if prev_co2 is not None:
        co2_rate = co2 - prev_co2
        if co2_rate > CO2_RATE_THRESHOLD_PPM and occupancy == 0:
            result.alerts.append({
                "type":     "review",
                "message":  (
                    f"[{zone_id}] CO₂ rising ({co2_rate:+.0f} ppm) "
                    "but PIR=0 — treating zone as occupied."
                ),
                "severity": "info",
            })

    return result


def check_setpoint_response(
    zone_id: str,
    setpoint_issued_at: datetime,
    current_temp: float,
    target_setpoint: float,
    tolerance: float = 1.0,
) -> AnomalyResult:
    """Detects HVAC fault when zone doesn't respond within timeout."""
    result = AnomalyResult()
    elapsed = (datetime.utcnow() - setpoint_issued_at).total_seconds() / 60

    if elapsed >= SETPOINT_RESPONSE_TIMEOUT_MIN:
        if abs(current_temp - target_setpoint) > tolerance:
            result.is_anomaly = True
            result.alerts.append({
                "type":     "fault",
                "message":  (
                    f"[{zone_id}] HVAC fault — zone has not reached setpoint "
                    f"{target_setpoint}°C after {elapsed:.0f} min "
                    f"(current: {current_temp}°C)."
                ),
                "severity": "critical",
            })

    return result


def check_feedback_conflict(
    zone_id: str,
    feedback_counts: dict[int, int],
) -> AnomalyResult:
    """
    feedback_counts: {-1: n_cold, 0: n_ok, +1: n_hot}
    Flags conflict if >30% say Too-Cold AND >30% say Too-Hot.
    """
    result = AnomalyResult()
    total = sum(feedback_counts.values())
    if total == 0:
        return result

    frac_cold = feedback_counts.get(-1, 0) / total
    frac_hot  = feedback_counts.get(+1, 0) / total

    if frac_cold > CONFLICT_THRESHOLD and frac_hot > CONFLICT_THRESHOLD:
        result.is_anomaly  = True
        result.review_flag = True
        result.alerts.append({
            "type":     "review",
            "message":  (
                f"[{zone_id}] Conflicting feedback: "
                f"{frac_cold:.0%} Too-Cold, {frac_hot:.0%} Too-Hot. "
                "Holding setpoint — consider zone subdivision."
            ),
            "severity": "warning",
        })

    return result


def check_confidence_gate(
    zone_id: str,
    confidence: float,
) -> AnomalyResult:
    """Blocks auto-apply if model confidence < 70%."""
    result = AnomalyResult()
    if confidence < CONFIDENCE_GATE:
        result.review_flag = True
        result.alerts.append({
            "type":     "review",
            "message":  (
                f"[{zone_id}] Model confidence {confidence:.0%} < "
                f"{CONFIDENCE_GATE:.0%} — queued for human review."
            ),
            "severity": "info",
        })
    return result
