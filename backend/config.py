"""
Central configuration — zones, tariff schedule, model weights, and
physical bounds. All tunable values live here; nowhere else.
"""
from pydantic_settings import BaseSettings

# ---------------------------------------------------------------------------
# Zone definitions
# ---------------------------------------------------------------------------
# Building: Nexus Corporate Tower, Pune — 6 HVAC zones
ZONES = [
    {"id": "zone_1", "name": "Open Office (Floors 2–4)", "type": "open_office",    "area_m2": 800, "capacity": 180},
    {"id": "zone_2", "name": "Cafeteria",               "type": "cafeteria",     "area_m2": 300, "capacity": 120},
    {"id": "zone_3", "name": "Server Room",             "type": "server_room",   "area_m2":  60, "capacity":   4},
    {"id": "zone_4", "name": "Reception / Lobby",       "type": "lobby",         "area_m2": 200, "capacity":  40},
    {"id": "zone_5", "name": "Executive Suite",         "type": "exec_suite",    "area_m2": 120, "capacity":  12},
    {"id": "zone_6", "name": "Basement / Car Park",     "type": "car_park",      "area_m2":1500, "capacity":  30},
]
ZONE_IDS = [z["id"] for z in ZONES]

# 24/7 zone types — never enter energy-save mode
ALWAYS_ON_ZONE_TYPES = {"server_room", "lobby"}

# ---------------------------------------------------------------------------
# Maharashtra commercial tariff
# ---------------------------------------------------------------------------
PEAK_WINDOWS = [(9, 12), (18, 22)]   # (start_hour_inclusive, end_hour_exclusive)
PEAK_RATE     = 9.5   # ₹/kWh
OFF_PEAK_RATE = 5.5   # ₹/kWh
AVG_RATE      = 7.0   # ₹/kWh — used for savings estimates

# India CEA 2023 grid emission factor
CO2_GRID_FACTOR_KG_KWH = 0.82

# Baseline observation period (days before AI adjustments begin)
BASELINE_DAYS = 7

# ---------------------------------------------------------------------------
# RL reward weights (per-building tunable)
# ---------------------------------------------------------------------------
W1_COMFORT   = 0.4
W2_ENERGY    = 0.4
W3_COMPLAINT = 0.2
PEAK_ENERGY_WEIGHT_BOOST = 0.30   # w2 increases 30% during peak hours

# ---------------------------------------------------------------------------
# Thermal comfort model
# ---------------------------------------------------------------------------
SUMMER_CLO      = 0.5   # May–Sep
WINTER_CLO      = 1.0   # Oct–Apr
SUMMER_MONTHS   = {5, 6, 7, 8, 9}
AIR_VELOCITY    = 0.1   # m/s (still air assumption)

# ---------------------------------------------------------------------------
# Setpoint bounds
# ---------------------------------------------------------------------------
SETPOINT_MIN       = 18.0   # °C
SETPOINT_MAX       = 28.0   # °C
HOLD_MODE_RANGE    =  4.0   # ±°C from last setpoint when zone is empty
DEFAULT_SETPOINT   = 24.0   # °C

# ---------------------------------------------------------------------------
# Anomaly detection
# ---------------------------------------------------------------------------
TEMP_MIN    =  5.0   # °C
TEMP_MAX    = 50.0   # °C
HUM_MIN     = 10.0   # %
HUM_MAX     = 95.0   # %
CO2_MIN     = 300    # ppm
CO2_MAX     = 5000   # ppm
SETPOINT_RESPONSE_TIMEOUT_MIN = 30

# ---------------------------------------------------------------------------
# Occupancy pre-conditioning
# ---------------------------------------------------------------------------
OCCUPANCY_TREND_THRESHOLD   = 0.20   # 20% rise → pre-condition
CO2_RATE_THRESHOLD_PPM      = 100    # ppm per 15-min interval
CONFIDENCE_GATE             = 0.70   # below this → queue for human review
PRECONDITIONING_ADVANCE_MIN = 20
COLD_START_DAYS             = 7      # exploration mode for new buildings

# ---------------------------------------------------------------------------
# Heat wave
# ---------------------------------------------------------------------------
HEAT_WAVE_TEMP_C          = 38.0
HEAT_WAVE_COOLING_HEADROOM = 1.0   # °C extra cooling headroom

# ---------------------------------------------------------------------------
# Conflicting feedback threshold
# ---------------------------------------------------------------------------
CONFLICT_THRESHOLD = 0.30   # if >30% too-cold AND >30% too-hot simultaneously

# ---------------------------------------------------------------------------
# Database
# ---------------------------------------------------------------------------
DATABASE_URL = "sqlite+aiosqlite:///./comfort.db"

# ---------------------------------------------------------------------------
# Pydantic-settings (reads from .env)
# ---------------------------------------------------------------------------
class Settings(BaseSettings):
    groq_api_key: str = ""
    openweather_api_key: str = ""
    simulation_speed_seconds: int = 60   # seconds of real time per simulated tick
    allowed_origins: str = ""            # comma-separated extra CORS origins

    class Config:
        env_file = ".env"
        extra = "ignore"

settings = Settings()
