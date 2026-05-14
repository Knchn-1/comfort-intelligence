"""
PPO RL Environment + Training Script (Stable-Baselines3).

Environment: HVACEnv (single-zone, vectorised across N zones at inference)

State (9 dims):
  [zone_temp, setpoint, occupancy, occupancy_trend,
   outdoor_temp, comfort_score, hour_of_day, day_of_week, energy_rate]

Action: Discrete(5) → delta ∈ {−2, −1, 0, +1, +2} °C

Reward:
  R = w1 × comfort_score − w2 × energy_cost − w3 × complaints
  During peak hours: w2 *= 1.30

Training: 100,000 steps — takes ~3–7 min on CPU.
Checkpoint saved to: artifacts/rl_agent/
"""

import os
import sys
import logging
import numpy as np
import gymnasium as gym
import gymnasium.spaces as spaces
from stable_baselines3 import PPO
from stable_baselines3.common.env_util import make_vec_env

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
log = logging.getLogger(__name__)

ARTIFACT_DIR = os.path.join(os.path.dirname(__file__), "..", "artifacts", "rl_agent")
TOTAL_STEPS  = 100_000

# Reward weights
W1, W2, W3 = 0.4, 0.4, 0.2
PEAK_BOOST  = 1.30

DELTA_MAP = {0: -2, 1: -1, 2: 0, 3: +1, 4: +2}


# ---------------------------------------------------------------------------
# Gymnasium Environment
# ---------------------------------------------------------------------------

class HVACEnv(gym.Env):
    """Single-zone HVAC control environment for PPO training."""
    metadata = {"render_modes": []}

    # Observation bounds
    OBS_LOW  = np.array([10.0, 16.0,  0.0, -20.0, -10.0,  0.0, 0.0, 0.0, 4.0], dtype=np.float32)
    OBS_HIGH = np.array([45.0, 30.0, 50.0,  20.0,  50.0,100.0,23.0, 6.0,12.0], dtype=np.float32)

    def __init__(self):
        super().__init__()
        self.action_space      = spaces.Discrete(5)
        self.observation_space = spaces.Box(self.OBS_LOW, self.OBS_HIGH, dtype=np.float32)
        self._step             = 0
        self._max_steps        = 96  # 24 hours × 4 intervals
        self._reset_state()

    # --- Internal helpers ---

    def _reset_state(self):
        self.zone_temp    = np.random.uniform(20.0, 32.0)
        self.setpoint     = np.random.uniform(20.0, 26.0)
        self.occupancy    = float(np.random.randint(0, 40))
        self.occ_trend    = 0.0
        self.outdoor_temp = np.random.uniform(22.0, 42.0)
        self.hour         = float(np.random.randint(0, 24))
        self.dow          = float(np.random.randint(0, 7))
        self.energy_rate  = np.random.choice([5.5, 9.5])

    def _get_obs(self) -> np.ndarray:
        pmv            = (self.zone_temp - 24.0) * 0.35
        comfort_score  = float(np.clip(100.0 - (abs(pmv) / 3.0) * 100.0, 0, 100))
        return np.array([
            self.zone_temp, self.setpoint, self.occupancy, self.occ_trend,
            self.outdoor_temp, comfort_score, self.hour, self.dow, self.energy_rate,
        ], dtype=np.float32)

    def _simulate_temp_response(self) -> float:
        """Simple thermal model: zone temp moves toward setpoint."""
        diff      = self.setpoint - self.zone_temp
        new_temp  = self.zone_temp + diff * 0.25 + np.random.normal(0, 0.2)
        # Occupancy heat load
        new_temp += self.occupancy / 100 * 0.5
        # Outdoor influence
        new_temp += (self.outdoor_temp - 25.0) * 0.03
        return float(np.clip(new_temp, 10, 45))

    def _compute_reward(self, comfort_score: float) -> float:
        energy_cost = abs(self.setpoint - 24.0) * 2.0 + self.occupancy * 0.1
        complaints  = max(0.0, abs(comfort_score - 50) / 50 * 5)

        w2 = W2 * (PEAK_BOOST if self.energy_rate > 7.0 else 1.0)
        return (W1 * comfort_score / 100
                - w2 * energy_cost / 30
                - W3 * complaints / 5)

    # --- Gym API ---

    def reset(self, *, seed=None, options=None):
        super().reset(seed=seed)
        self._reset_state()
        self._step = 0
        return self._get_obs(), {}

    def step(self, action: int):
        delta         = DELTA_MAP[action]
        self.setpoint = float(np.clip(self.setpoint + delta, 18.0, 28.0))
        self.zone_temp = self._simulate_temp_response()

        # Advance time
        self.hour      = (self.hour + 0.25) % 24
        self.energy_rate = 9.5 if (9 <= self.hour < 12 or 18 <= self.hour < 22) else 5.5

        # Stochastic occupancy
        prev_occ       = self.occupancy
        self.occupancy = float(np.clip(
            self.occupancy + np.random.normal(0, 3), 0, 50
        ))
        self.occ_trend = self.occupancy - prev_occ

        obs            = self._get_obs()
        pmv            = (self.zone_temp - 24.0) * 0.35
        comfort_score  = float(np.clip(100.0 - (abs(pmv) / 3.0) * 100.0, 0, 100))
        reward         = self._compute_reward(comfort_score)

        self._step    += 1
        terminated     = self._step >= self._max_steps
        return obs, reward, terminated, False, {}

    def render(self):
        pass


# ---------------------------------------------------------------------------
# Training
# ---------------------------------------------------------------------------

def train():
    os.makedirs(ARTIFACT_DIR, exist_ok=True)
    log.info("Training PPO for %d steps…", TOTAL_STEPS)

    vec_env = make_vec_env(HVACEnv, n_envs=4, seed=42, monitor_dir=ARTIFACT_DIR)

    model = PPO(
        policy         = "MlpPolicy",
        env            = vec_env,
        n_steps        = 512,
        batch_size     = 128,
        n_epochs       = 10,
        gamma          = 0.99,
        learning_rate  = 3e-4,
        ent_coef       = 0.01,
        verbose        = 1,
    )
    model.learn(total_timesteps=TOTAL_STEPS)
    model.save(os.path.join(ARTIFACT_DIR, "ppo_hvac"))
    log.info("PPO model saved to %s", ARTIFACT_DIR)


if __name__ == "__main__":
    train()
