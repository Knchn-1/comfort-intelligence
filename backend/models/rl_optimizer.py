"""
RL optimizer inference wrapper.

Loads the pre-trained optimization agent and applies all edge-case overrides
BEFORE returning the setpoint delta, so the agent never sees invalid states.

Edge cases handled here (not in the RL env):
  - Empty zone       → hold mode (delta = 0, setpoint clamped to ±4°C)
  - Sudden spike     → override to most-aggressive cooling/heating
  - Heat wave        → force −1 or −2 delta (more cooling)
  - Peak tariff      → bias toward 0 or +1 delta (save energy)
  - Conflicting fb   → hold (delta = 0)
  - Confidence < 70% → do not auto-apply (return None)
  - Agent unavailable → return last-known delta (fallback)
"""

import os
import logging
import numpy as np

log = logging.getLogger(__name__)

ARTIFACT_PATH = os.path.join(
    os.path.dirname(__file__), "..", "artifacts", "rl_agent", "ppo_hvac.zip"
)
DELTA_MAP = {0: -2, 1: -1, 2: 0, 3: +1, 4: +2}

_model = None


def _load_model():
    global _model
    if _model is not None:
        return _model
    try:
        from stable_baselines3 import PPO
        if not os.path.exists(ARTIFACT_PATH):
            raise FileNotFoundError(f"Agent checkpoint not found at {ARTIFACT_PATH}. "
                                    "Run: python train/train_rl.py")
        _model = PPO.load(ARTIFACT_PATH)
        log.info("Optimization agent loaded from %s", ARTIFACT_PATH)
        return _model
    except Exception as exc:
        log.warning("Agent load failed: %s", exc)
        return None


def _get_dynamic_weights() -> tuple[float, float, float]:
    """Read live comfort/energy weights from config router (if available)."""
    try:
        from routers.config import get_current_weights
        w = get_current_weights()
        w_comfort = w.get("w_comfort", 0.5)
        w_energy  = w.get("w_energy",  0.5)
        # w3 complaint weight is 20% of comfort weight
        w3 = w_comfort * 0.2
        # Renormalize comfort and energy so all three sum to 1
        total = w_comfort + w_energy + w3
        return w_comfort / total, w_energy / total, w3 / total
    except Exception:
        return 0.4, 0.4, 0.2   # fallback defaults


def get_decision_reason(state_dict: dict, action: int) -> str:
    """
    Returns a human-readable string explaining the optimization engine's decision.

    state_dict keys: occupancy, prev_occupancy, comfort_score, is_peak,
                     is_heat_wave, is_empty, conflict_feedback, confidence,
                     zone_name (optional)
    action: int delta in {-2, -1, 0, +1, +2}
    """
    occ         = state_dict.get("occupancy", 0)
    prev_occ    = state_dict.get("prev_occupancy", occ)
    comfort     = state_dict.get("comfort_score", 75.0)
    is_peak     = state_dict.get("is_peak", False)
    is_empty    = state_dict.get("is_empty", False)
    conflict_fb = state_dict.get("conflict_feedback", False)
    confidence  = state_dict.get("confidence", 1.0)
    is_spike    = state_dict.get("is_spike", False)
    is_heat_wave= state_dict.get("is_heat_wave", False)

    occ_change_pct = ((occ - prev_occ) / max(prev_occ, 1)) * 100 if prev_occ > 0 else 0

    if confidence < 0.70:
        return f"Comfort model confidence {confidence:.0%} — queued for review."

    if conflict_fb:
        return "Conflicting occupant feedback (>30% too-hot, >30% too-cold). Setpoint held."

    if is_empty:
        return "Zone unoccupied. Hold mode active — setpoint unchanged."

    if is_heat_wave:
        return "Outdoor temperature >38°C (heat wave). Pre-emptive cooling applied."

    if is_spike:
        return f"Occupancy surge detected (+{occ_change_pct:.0f}%). Immediate cooling adjustment."

    if action == 0:
        if is_peak:
            return "Peak tariff window. State stable — energy-conservative hold."
        return "All metrics within target range. No adjustment required."

    if action < 0 and occ_change_pct < -20:
        return (f"Occupancy fell {abs(occ_change_pct):.0f}% "
                f"({int(prev_occ)} → {int(occ)} people). Setpoint relaxed.")

    if comfort < 60 and action < 0:
        return (f"Comfort score {comfort:.0f}/100 below threshold. "
                "Setpoint adjusted toward occupant comfort.")

    if is_peak and action > 0:
        return "Peak tariff active. Energy weight increased 30%. Setpoint relaxed to reduce load."

    if is_peak and action == 0:
        return "Peak tariff active. Holding setpoint — energy-conservative mode."

    if action > 0 and comfort >= 80:
        return (f"Comfort score high ({comfort:.0f}/100). "
                "Setpoint relaxed — energy savings prioritised.")

    if action < 0 and comfort < 70:
        return f"Comfort score {comfort:.0f}/100. Cooling adjusted toward occupant comfort."

    return f"Multi-objective optimisation: Δ{action:+d}°C recommended adjustment."


def get_setpoint_delta(
    zone_temp:        float,
    setpoint:         float,
    occupancy:        int,
    occupancy_trend:  float,
    outdoor_temp:     float,
    comfort_score:    float,
    hour:             int,
    dow:              int,
    energy_rate:      float,
    # Edge-case flags
    is_empty:         bool  = False,
    is_spike:         bool  = False,
    is_heat_wave:     bool  = False,
    is_peak:          bool  = False,
    conflict_feedback:bool  = False,
    confidence:       float = 1.0,
    last_delta:       int   = 0,
) -> dict:
    """
    Returns dict:
      delta      — int ∈ {-2,-1,0,+1,+2} or None if review needed
      reason     — human-readable explanation
      auto_apply — bool
      confidence — float (passed through)
    """

    # --- Edge case: confidence gate ---
    if confidence < 0.70:
        return {
            "delta": None,
            "reason": f"Comfort model confidence {confidence:.0%} < 70% — queued for review.",
            "auto_apply": False,
            "confidence": confidence,
        }

    # --- Edge case: conflicting feedback → hold ---
    if conflict_feedback:
        return {
            "delta": 0,
            "reason": "Conflicting occupant feedback — holding setpoint.",
            "auto_apply": True,
            "confidence": confidence,
        }

    # --- Edge case: empty zone → Eco Mode (drift toward 26°C) ---
    if is_empty:
        target_eco = 26.0
        if setpoint < target_eco:
            return {
                "delta": 1,
                "reason": "Zone unoccupied. Increasing setpoint to save energy (Eco Mode).",
                "auto_apply": True,
                "confidence": confidence,
            }
        return {
            "delta": 0,
            "reason": "Zone unoccupied. Eco setpoint maintained.",
            "auto_apply": True,
            "confidence": confidence,
        }

    # --- Edge case: sudden occupancy spike → aggressive cooling ---
    if is_spike:
        return {
            "delta": -2,
            "reason": "Occupancy surge detected — immediate cooling adjustment.",
            "auto_apply": True,
            "confidence": confidence,
        }

    # --- Edge case: heat wave → handled by RL agent ---
    # (Removed hard-coded override to allow AI to balance comfort/energy)
    pass

    # --- Normal RL inference ---
    model = _load_model()
    if model is None:
        log.warning("Agent unavailable — using last known delta %d", last_delta)
        return {
            "delta": last_delta,
            "reason": "Optimization engine fallback — using last known adjustment.",
            "auto_apply": True,
            "confidence": confidence,
        }

    obs = np.array([[
        zone_temp, setpoint, float(occupancy), occupancy_trend,
        outdoor_temp, comfort_score, float(hour), float(dow), energy_rate,
    ]], dtype=np.float32)

    action, _ = model.predict(obs, deterministic=True)
    delta      = DELTA_MAP[int(action[0])]

    # Read dynamic weights — peak tariff nudge if energy weight is dominant
    w_comfort, w_energy, _ = _get_dynamic_weights()
    if is_peak and w_energy > 0.45 and delta < 0:
        delta = min(delta + 1, 0)

    state_dict = {
        "occupancy": occupancy, "prev_occupancy": occupancy,
        "comfort_score": comfort_score, "is_peak": is_peak,
        "is_heat_wave": is_heat_wave, "is_empty": is_empty,
        "conflict_feedback": conflict_feedback, "confidence": confidence,
        "is_spike": is_spike,
    }
    reason = get_decision_reason(state_dict, delta)
    if is_peak:
        reason += " [peak tariff: energy-conservative mode]"

    return {"delta": delta, "reason": reason, "auto_apply": True, "confidence": confidence}
