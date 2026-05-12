"""
/config — runtime tunable parameters exposed to the frontend.

Currently: comfort/energy tradeoff weights.
Stored in-memory (no DB needed — they reset on restart, which is fine for demo).
"""

from fastapi import APIRouter
from pydantic import BaseModel, field_validator

router = APIRouter(prefix="/config", tags=["config"])

# ---------------------------------------------------------------------------
# In-memory weight store (defaults: balanced 50/50)
# ---------------------------------------------------------------------------
_weights: dict = {"w_comfort": 0.5, "w_energy": 0.5}


class WeightsPayload(BaseModel):
    w_comfort: float
    w_energy: float

    @field_validator("w_comfort", "w_energy")
    @classmethod
    def _clamp(cls, v: float) -> float:
        return round(max(0.0, min(1.0, v)), 3)


@router.get("/weights")
async def get_weights():
    """Return current comfort/energy reward weights."""
    return _weights


@router.post("/weights")
async def set_weights(body: WeightsPayload):
    """
    Update reward weights.  w_comfort + w_energy are normalised to sum to 1.0.
    Frontend maps slider 0→1  →  w_energy=slider, w_comfort=1-slider.
    """
    total = body.w_comfort + body.w_energy
    if total <= 0:
        total = 1.0
    _weights["w_comfort"] = round(body.w_comfort / total, 3)
    _weights["w_energy"]  = round(body.w_energy  / total, 3)
    return {"status": "ok", **_weights}


def get_current_weights() -> dict:
    """Helper imported by rl_optimizer to read live weights."""
    return _weights
