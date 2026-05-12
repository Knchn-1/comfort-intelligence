"""
Maharashtra commercial electricity tariff service.

Peak windows  : 09:00–12:00 and 18:00–22:00
Peak rate     : ₹9.50 / kWh
Off-peak rate : ₹5.50 / kWh

The RL reward function reads is_peak to apply the 30% w2 boost.
"""

from datetime import datetime
from config import PEAK_WINDOWS, PEAK_RATE, OFF_PEAK_RATE


def get_tariff(dt: datetime | None = None) -> dict:
    """
    Returns tariff info for the given (or current) datetime.

    Returns
    -------
    dict with keys:
        rate      — ₹/kWh (float)
        is_peak   — bool
        window    — human-readable label
    """
    dt = dt or datetime.now()
    hour = dt.hour

    for start, end in PEAK_WINDOWS:
        if start <= hour < end:
            return {
                "rate":    PEAK_RATE,
                "is_peak": True,
                "window":  f"Peak ({start:02d}:00–{end:02d}:00)",
            }

    return {
        "rate":    OFF_PEAK_RATE,
        "is_peak": False,
        "window":  "Off-Peak",
    }
