"""
Building simulation — Nexus Corporate Tower, Pune.
Emits realistic 15-min zone readings for 6 distinct zones:

  zone_1  Open Office (Floors 2–4) — fills 09:00, empties 18:30, weekend skeleton
  zone_2  Cafeteria                — dual peaks: morning coffee (09:00) + lunch (13:00)
  zone_3  Server Room              — always occupied 24×7, critical cooling
  zone_4  Reception / Lobby        — always-on, peaks at arrival & departure
  zone_5  Executive Suite          — low density, 10:00–17:00 weekdays
  zone_6  Basement / Car Park      — daytime only, Mon–Fri

CO₂ intentionally leads PIR by one interval to test hidden-occupancy detection.
"""

import math
import random
from datetime import datetime, timezone


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def _gaussian_noise(sigma: float = 0.3) -> float:
    return random.gauss(0, sigma)


# ---------------------------------------------------------------------------
# Per-zone occupancy fraction at a given simulated time
# Returns value in [0, 1] (fraction of zone capacity)
# ---------------------------------------------------------------------------

def _occupancy_fraction(zone_type: str, hour: float, dow: int, sim_day: int) -> float:
    """
    Nexus Corporate Tower — realistic occupancy per zone type.
    dow: 0=Monday … 6=Sunday
    hour: float, e.g. 9.5 = 09:30
    """
    is_weekend = dow >= 5

    if zone_type == "open_office":
        # Standard 9-to-6 office; weekend skeleton staff only
        if is_weekend:
            return 0.03
        if 9.0 <= hour < 18.5:
            ramp  = _clamp((hour - 9.0) / 1.5, 0, 1)
            decay = _clamp((18.5 - hour) / 1.5, 0, 1)
            return _clamp(0.90 * ramp * decay + random.uniform(-0.05, 0.05), 0, 1)
        return 0.02

    elif zone_type == "cafeteria":
        # Dual peaks: morning coffee (08:30-10:00) and lunch (12:00-14:00)
        if is_weekend:
            return _clamp(0.1 + random.uniform(-0.05, 0.05), 0, 1)
        base = 0.05
        if 8.5 <= hour < 21.0:
            morning = math.exp(-0.5 * ((hour - 9.0) / 0.6) ** 2) * 0.55
            lunch   = math.exp(-0.5 * ((hour - 13.0) / 0.8) ** 2) * 0.95
            snack   = math.exp(-0.5 * ((hour - 16.5) / 0.5) ** 2) * 0.3
            base = max(morning, lunch, snack)
        return _clamp(base + random.uniform(-0.05, 0.05), 0, 1)

    elif zone_type == "server_room":
        # Always occupied (24x7 critical cooling); minor shift-change bumps
        bump = 0.15 * (math.exp(-0.5 * ((hour - 9) / 0.5) ** 2)
                      + math.exp(-0.5 * ((hour - 18) / 0.5) ** 2))
        return _clamp(0.80 + bump + random.uniform(-0.03, 0.03), 0.7, 1.0)

    elif zone_type == "lobby":
        # Reception: open 07:00-20:00, skeleton overnight
        if 7.0 <= hour < 20.0:
            # Peaks at arrival (09:00) and departure (17:30-18:30)
            arrival   = math.exp(-0.5 * ((hour - 9.0) / 0.8) ** 2) * 0.75
            departure = math.exp(-0.5 * ((hour - 18.0) / 0.7) ** 2) * 0.70
            base = max(0.25, max(arrival, departure))
            return _clamp(base + random.uniform(-0.05, 0.05), 0, 1)
        return _clamp(0.08 + random.uniform(-0.03, 0.03), 0, 1)

    elif zone_type == "exec_suite":
        # Low density, 10:00-17:00 weekdays; very low on weekends
        if is_weekend:
            return _clamp(0.05 + random.uniform(-0.02, 0.02), 0, 1)
        if 10.0 <= hour < 17.0:
            return _clamp(0.55 + 0.2 * math.sin((hour - 10) * math.pi / 7)
                          + random.uniform(-0.05, 0.05), 0, 1)
        return 0.05

    elif zone_type == "car_park":
        # Fills up during office hours Mon-Fri; nearly empty evenings/weekends
        if is_weekend:
            return _clamp(0.08 + random.uniform(-0.03, 0.03), 0, 1)
        if 8.0 <= hour < 20.0:
            # Inverse of office occupancy (full when people are IN the building)
            peak = math.exp(-0.5 * ((hour - 10) / 3.0) ** 2) * 0.75
            return _clamp(peak + random.uniform(-0.05, 0.05), 0, 1)
        return _clamp(0.05 + random.uniform(-0.02, 0.02), 0, 1)

    return 0.0



# ---------------------------------------------------------------------------
# Simulate a single reading for one zone
# ---------------------------------------------------------------------------

def simulate_zone_reading(
    zone: dict,
    sim_dt: datetime,
    outdoor_temp: float,
    prev_co2: float | None = None,
    sim_day: int = 1,
) -> dict:
    """
    Returns a dict matching ZoneReading columns, plus occupancy_trend.
    """
    hour = sim_dt.hour + sim_dt.minute / 60.0
    dow  = sim_dt.weekday()

    occ_frac = _occupancy_fraction(zone["type"], hour, dow, sim_day)
    occupancy = int(occ_frac * zone["capacity"])

    # Temperature: outdoor influence + occupancy heat load
    base_temp = 22.0 + (outdoor_temp - 30.0) * 0.15
    heat_load  = occ_frac * 2.0
    zone_temp  = _clamp(base_temp + heat_load + _gaussian_noise(0.4), 18.0, 38.0)

    humidity = _clamp(50.0 + occ_frac * 10.0 + _gaussian_noise(2.0), 25.0, 85.0)

    # CO₂ intentionally leads PIR occupancy by ~one interval
    co2_base = 400.0 + occ_frac * 1200.0
    co2 = _clamp(co2_base + _gaussian_noise(20.0), 350.0, 4500.0)

    # Optionally inject bad sensor data (0.1% chance)
    is_valid = True
    if random.random() < 0.001:
        zone_temp = random.choice([-10.0, 80.0])  # out-of-bounds
        is_valid = False

    return {
        "zone_id":    zone["id"],
        "timestamp":  sim_dt.isoformat(),
        "zone_temp":  round(zone_temp, 2),
        "humidity":   round(humidity, 1),
        "co2":        round(co2, 0),
        "occupancy":  occupancy,
        "outdoor_temp": round(outdoor_temp, 1),
        "is_valid":   is_valid,
        # Derived signals (not stored, used inline)
        "_occ_frac":  occ_frac,
        "_prev_co2":  prev_co2,
    }


# ---------------------------------------------------------------------------
# Outdoor temperature mock (with heat-wave support)
# ---------------------------------------------------------------------------

def mock_outdoor_temp(sim_dt: datetime, heat_wave: bool = False) -> float:
    """Sinusoidal daily cycle around a seasonal mean."""
    hour   = sim_dt.hour + sim_dt.minute / 60.0
    month  = sim_dt.month
    # Seasonal mean for Pune, India
    seasonal_mean = 28.0 + 6.0 * math.cos((month - 4) * math.pi / 6)
    daily_swing   = 7.0 * math.sin((hour - 6) * math.pi / 12)
    base = seasonal_mean + daily_swing + _gaussian_noise(0.5)
    if heat_wave:
        base += 8.0
    return round(_clamp(base, 10.0, 48.0), 1)


# ---------------------------------------------------------------------------
# Action log generator — produces realistic Optimization Engine decisions
# ---------------------------------------------------------------------------

from datetime import timedelta

# Nexus Corporate Tower zone metadata (mirrors config.ZONES)
_ZONE_NAMES = {
    "zone_1": "Open Office (Floors 2–4)",
    "zone_2": "Cafeteria",
    "zone_3": "Server Room",
    "zone_4": "Reception / Lobby",
    "zone_5": "Executive Suite",
    "zone_6": "Basement / Car Park",
}

_ZONE_TYPES = {
    "zone_1": "open_office",
    "zone_2": "cafeteria",
    "zone_3": "server_room",
    "zone_4": "lobby",
    "zone_5": "exec_suite",
    "zone_6": "car_park",
}

_ALWAYS_ON = {"server_room", "lobby"}


def generate_action_log(zone_states: dict, sim_dt: datetime, tariff: dict) -> list[dict]:
    """
    Given current zone_states dict (zone_id → state), generate a list of
    realistic Optimization Engine decision entries.

    Returns a list of dicts compatible with GET /dashboard/action-log.
    """
    import uuid
    entries = []
    is_peak = tariff.get("is_peak", False)
    avg_rate = tariff.get("rate", 7.0)

    for zone_id, state in zone_states.items():
        zone_type = _ZONE_TYPES.get(zone_id, "office")
        zone_name = _ZONE_NAMES.get(zone_id, zone_id)
        occupancy  = state.get("occupancy", 0)
        occ_frac   = state.get("_occ_frac", 0.5)
        comfort    = state.get("comfort_score", 75.0) or 75.0
        confidence = round(random.uniform(0.71, 0.97), 2)
        delta      = state.get("recommended_delta", 0) or 0
        setpoint   = state.get("setpoint", 24.0) or 24.0

        # Determine status and reason
        if zone_type in _ALWAYS_ON:
            status  = "held"
            delta   = 0
            reason  = ("Critical zone (24×7 operation) — energy-save disabled. "
                       "Setpoint maintained for continuous operation.")
            confidence = 1.0
        elif confidence < 0.70:
            status  = "review-queued"
            reason  = f"Comfort model confidence {confidence:.0%} — queued for operator review."
        elif occ_frac < 0.05 and zone_type not in _ALWAYS_ON:
            status  = "auto-applied"
            delta   = 0
            reason  = "Zone unoccupied. Hold mode active — setpoint unchanged."
        elif is_peak and delta > 0:
            status  = "auto-applied"
            reason  = f"Peak tariff active (₹{avg_rate}/kWh). Energy weight boosted 30%."
        elif comfort < 65 and delta < 0:
            status  = "auto-applied"
            reason  = (f"Comfort score {comfort:.0f}/100 below threshold. "
                       "Setpoint adjusted toward occupant comfort.")
        elif comfort > 82 and is_peak:
            status  = "auto-applied"
            delta   = min(delta + 1, 2)
            reason  = (f"Comfort score high ({comfort:.0f}/100). "
                       "Setpoint relaxed during peak tariff — energy prioritised.")
        elif delta != 0:
            status  = "auto-applied"
            occ_pct = int(occ_frac * 100)
            reason  = (f"Occupancy at {occ_pct}%. "
                       f"Multi-objective optimisation: Δ{delta:+d}°C recommended adjustment.")
        else:
            status  = "auto-applied"
            reason  = "All metrics within target range. No adjustment required."

        # Estimate saving: ₹/hr — uses correct zone areas (Nexus Corporate Tower)
        area_m2 = {"zone_1": 800, "zone_2": 300, "zone_3": 60,
                   "zone_4": 200, "zone_5": 120, "zone_6": 1500}.get(zone_id, 100)
        kwh_hr  = delta * area_m2 * 0.05 / 1000 * occ_frac
        est_saving_inr = round(kwh_hr * avg_rate, 1)

        # Stagger timestamps: most recent per-zone
        ts_offset = random.randint(0, 45)
        ts = (sim_dt - timedelta(minutes=ts_offset)).isoformat()

        entries.append({
            "id":                 str(uuid.uuid4()),
            "timestamp":          ts,
            "zone_id":            zone_id,
            "zone_name":          zone_name,
            "action_delta":       delta,
            "reason":             reason,
            "comfort_score":      round(float(comfort), 1),
            "estimated_saving_inr": est_saving_inr,
            "confidence":         confidence,
            "status":             status,
        })

    # Sort newest first
    entries.sort(key=lambda e: e["timestamp"], reverse=True)
    return entries


# ---------------------------------------------------------------------------
# Session-level kWh estimators for the Zone Comparison panel
# ---------------------------------------------------------------------------

def estimate_session_kwh(zone_states: dict, hours_elapsed: float = 1.0) -> tuple[float, float]:
    """
    Returns (baseline_kwh, optimized_kwh) for the current session.

    baseline_kwh: load adjusted for fixed 22°C setpoint and occupancy fraction.
    optimized_kwh: per-zone load adjusted by setpoint delta from 22°C and occupancy fraction.

    COP model: Q = 2.5 kW base × occupancy_frac × (1 - (setpoint - 22.0) * 0.08)
    """
    baseline_kwh = 0.0
    opt_kwh = 0.0
    
    for state in zone_states.values():
        occ_frac = state.get("_occ_frac", 0.5)
        setpoint = state.get("setpoint", 24.0)
        
        # Calculate baseline load (fixed 22C setpoint)
        base_load_kw = 2.5 * max(occ_frac, 0.1) * (1.0 - (22.0 - 22.0) * 0.08)
        baseline_kwh += base_load_kw * hours_elapsed
        
        # Calculate offset from the 22C baseline
        offset   = setpoint - 22.0
        load_kw  = 2.5 * max(occ_frac, 0.1) * (1.0 - offset * 0.08)
        opt_kwh += load_kw * hours_elapsed

    return round(baseline_kwh, 1), round(max(opt_kwh, 0.1), 1)
