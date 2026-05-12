"""
Comfort model inference wrapper.

Loads the pre-trained LightGBM artifact and exposes:
  predict_pmv(...)     → raw PMV value (−3..+3)
  predict_comfort(...) → comfort score (0..100)
"""

import os
import pickle
import logging
import datetime
import warnings
import numpy as np

from config import SUMMER_CLO, WINTER_CLO, SUMMER_MONTHS, AIR_VELOCITY

log = logging.getLogger(__name__)

_ARTIFACT_PATH = os.path.join(os.path.dirname(__file__), "..", "artifacts", "comfort_model.pkl")
_artifact: dict | None = None


def _load() -> dict:
    global _artifact
    if _artifact is None:
        if not os.path.exists(_ARTIFACT_PATH):
            raise FileNotFoundError(
                f"Comfort model not found at {_ARTIFACT_PATH}. "
                "Run: python train/train_comfort.py"
            )
        with open(_ARTIFACT_PATH, "rb") as f:
            _artifact = pickle.load(f)
        log.info("Comfort model loaded (CV RMSE=%.4f)", _artifact.get("cv_rmse", -1))
    return _artifact


def _clothing_insulation(month: int | None = None) -> float:
    if month is None:
        month = datetime.datetime.now().month
    return SUMMER_CLO if month in SUMMER_MONTHS else WINTER_CLO


def predict_pmv(
    zone_temp: float,
    humidity: float,
    occupancy_density: float,   # occupants / m²
    mean_radiant_temp: float | None = None,
    air_velocity: float | None = None,
    month: int | None = None,
) -> tuple[float, float]:
    """
    Returns (pmv, confidence).

    pmv ∈ [−3, +3] per ASHRAE Standard 55.
    confidence: 1.0 if model loaded, 0.5 if using ASHRAE default fallback.
    """
    try:
        art   = _load()
        model = art["model"]

        tr    = mean_radiant_temp if mean_radiant_temp is not None else zone_temp
        vel   = air_velocity      if air_velocity      is not None else AIR_VELOCITY
        clo   = _clothing_insulation(month)
        # Estimate metabolic rate from occupancy density (seated=1.2 met, active=1.8 met)
        met   = 1.2 + min(occupancy_density * 0.3, 0.6)

        X     = np.array([[zone_temp, tr, vel, humidity, met, clo]])
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", UserWarning)
            pmv = float(model.predict(X)[0])
        pmv   = float(np.clip(pmv, -3, 3))
        return pmv, 1.0

    except Exception as exc:
        log.warning("Comfort model predict failed: %s — using ASHRAE default.", exc)
        # ASHRAE 55 neutral: 22–26°C → PMV ≈ 0
        pmv = (zone_temp - 24.0) * 0.35
        return float(np.clip(pmv, -3, 3)), 0.5


def predict_comfort(
    zone_temp: float,
    humidity: float,
    occupancy_density: float,
    mean_radiant_temp: float | None = None,
    air_velocity: float | None = None,
    month: int | None = None,
) -> tuple[float, float]:
    """
    Returns (comfort_score 0–100, confidence 0–1).
    PMV = 0 is ideal (score 100). PMV = ±3 is worst (score 0).
    Formula: comfort_score = 100 - (|PMV| / 3) * 100
    """
    pmv, conf = predict_pmv(
        zone_temp, humidity, occupancy_density,
        mean_radiant_temp, air_velocity, month
    )
    score = 100.0 - (abs(pmv) / 3.0) * 100.0
    score = float(np.clip(score, 0, 100))
    return score, conf
