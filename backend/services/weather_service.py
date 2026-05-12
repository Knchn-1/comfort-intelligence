"""
Weather service — returns mock outdoor conditions.
Shape is identical to what an OpenWeatherMap onecall response would provide,
so swapping to the real API later is a one-line change.

Includes:
  - Realistic sinusoidal daily/seasonal cycle for Pune, India
  - Triggered heat-wave mode when outdoor_temp > 38°C
  - Solar radiation estimate (W/m²)
"""

import math
import random
from datetime import datetime
from config import HEAT_WAVE_TEMP_C


def get_weather(sim_dt: datetime | None = None) -> dict:
    """
    Returns current mock weather conditions.
    If sim_dt is None, uses wall-clock time.
    """
    dt = sim_dt or datetime.utcnow()
    hour  = dt.hour + dt.minute / 60.0
    month = dt.month

    # Seasonal mean temperature (Pune climate)
    seasonal_mean = 28.0 + 6.0 * math.cos((month - 4) * math.pi / 6)
    daily_swing   = 7.0 * math.sin((hour - 6) * math.pi / 12)
    outdoor_temp  = round(seasonal_mean + daily_swing + random.gauss(0, 0.4), 1)

    outdoor_humidity = round(max(20.0, min(95.0, 55.0 + random.gauss(0, 3))), 1)

    # Solar radiation: zero at night, peaks at noon
    if 6 <= hour <= 18:
        solar = max(0.0, 800.0 * math.sin((hour - 6) * math.pi / 12))
    else:
        solar = 0.0
    solar = round(solar + random.gauss(0, 20), 1)

    # Next-hour forecast: slightly warmer if mid-day
    forecast_temp = round(outdoor_temp + (0.5 if 10 <= hour <= 14 else -0.2), 1)

    is_heat_wave = outdoor_temp >= HEAT_WAVE_TEMP_C

    return {
        "outdoor_temp":       outdoor_temp,
        "outdoor_humidity":   outdoor_humidity,
        "solar_radiation":    max(0.0, solar),
        "forecast_temp_1h":   forecast_temp,
        "is_heat_wave":       is_heat_wave,
        "source":             "mock",
    }
