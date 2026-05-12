"""
SQLAlchemy async ORM — tables and session factory.
SQLite for prototype; swap DATABASE_URL to PostgreSQL+TimescaleDB for prod.
"""
from datetime import datetime
from sqlalchemy import Column, Integer, Float, String, Boolean, DateTime, Text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from config import DATABASE_URL

engine = create_async_engine(DATABASE_URL, echo=False, future=True)
AsyncSessionLocal = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
Base = declarative_base()


# ---------------------------------------------------------------------------
# Tables
# ---------------------------------------------------------------------------

class ZoneReading(Base):
    """Raw sensor reading — one row per zone per 15-min tick."""
    __tablename__ = "zone_readings"

    id            = Column(Integer, primary_key=True, index=True)
    zone_id       = Column(String, index=True, nullable=False)
    timestamp     = Column(DateTime, default=datetime.utcnow, index=True)
    zone_temp     = Column(Float, nullable=False)
    humidity      = Column(Float, nullable=False)
    co2           = Column(Float, nullable=False)
    occupancy     = Column(Integer, nullable=False)
    outdoor_temp  = Column(Float, nullable=True)
    is_valid      = Column(Boolean, default=True)


class Setpoint(Base):
    """Setpoint record — one row per zone per optimisation cycle."""
    __tablename__ = "setpoints"

    id                 = Column(Integer, primary_key=True, index=True)
    zone_id            = Column(String, index=True, nullable=False)
    timestamp          = Column(DateTime, default=datetime.utcnow, index=True)
    setpoint           = Column(Float, nullable=False)
    comfort_score      = Column(Float, nullable=True)
    energy_kwh         = Column(Float, nullable=True)
    recommended_delta  = Column(Integer, nullable=True)   # −2..+2
    source             = Column(String, default="ai")     # "ai" | "manual" | "fallback"


class FeedbackEvent(Base):
    """User comfort feedback — −1 / 0 / +1."""
    __tablename__ = "feedback_events"

    id        = Column(Integer, primary_key=True, index=True)
    zone_id   = Column(String, index=True, nullable=False)
    timestamp = Column(DateTime, default=datetime.utcnow)
    value     = Column(Integer, nullable=False)   # −1, 0, or +1


class Alert(Base):
    """Anomaly / fallback / review-flag alerts."""
    __tablename__ = "alerts"

    id        = Column(Integer, primary_key=True, index=True)
    zone_id   = Column(String, index=True, nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    type      = Column(String, nullable=False)    # "anomaly"|"fallback"|"review"|"fault"
    message   = Column(Text, nullable=False)
    severity  = Column(String, default="warning") # "info"|"warning"|"critical"
    resolved  = Column(Boolean, default=False)


class OccupancyPattern(Base):
    """Learned 30-day rolling occupancy pattern per zone."""
    __tablename__ = "occupancy_patterns"

    id             = Column(Integer, primary_key=True, index=True)
    zone_id        = Column(String, index=True, nullable=False)
    day_of_week    = Column(Integer, nullable=False)   # 0=Mon … 6=Sun
    hour           = Column(Integer, nullable=False)   # 0–23
    mean_occupancy = Column(Float, nullable=False)
    confidence     = Column(Float, nullable=False)     # 0–1
    updated_at     = Column(DateTime, default=datetime.utcnow)


class EnergyBaseline(Base):
    """Per-zone per-day energy baseline (first 7 days, observation-only)."""
    __tablename__ = "energy_baselines"

    id         = Column(Integer, primary_key=True, index=True)
    zone_id    = Column(String, index=True, nullable=False)
    date       = Column(String, nullable=False)    # ISO date string
    energy_kwh = Column(Float, nullable=False)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def init_db() -> None:
    """Create all tables on first run."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def get_db():
    """Dependency-injection helper for FastAPI route handlers."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
