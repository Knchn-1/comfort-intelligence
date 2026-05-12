"""
/api/feedback — user comfort feedback (−1 Too Cold, 0 OK, +1 Too Hot).
"""
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, field_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db, FeedbackEvent
from config import ZONES

router = APIRouter(prefix="/api/feedback", tags=["feedback"])


class FeedbackIn(BaseModel):
    zone_id: str
    value:   int   # −1, 0, or +1

    @field_validator("value")
    @classmethod
    def validate_value(cls, v):
        if v not in (-1, 0, 1):
            raise ValueError("value must be -1, 0, or +1")
        return v


@router.post("")
async def submit_feedback(body: FeedbackIn, db: AsyncSession = Depends(get_db)):
    if not any(z["id"] == body.zone_id for z in ZONES):
        raise HTTPException(status_code=404, detail=f"Zone {body.zone_id} not found")

    fb = FeedbackEvent(zone_id=body.zone_id, value=body.value)
    db.add(fb)
    await db.commit()
    return {"status": "ok", "zone_id": body.zone_id, "value": body.value}


@router.get("/{zone_id}/summary")
async def feedback_summary(zone_id: str, db: AsyncSession = Depends(get_db)):
    """Last-2h feedback counts per value."""
    cutoff = datetime.utcnow() - timedelta(hours=2)
    res = await db.execute(
        select(FeedbackEvent).where(
            FeedbackEvent.zone_id == zone_id,
            FeedbackEvent.timestamp >= cutoff,
        )
    )
    events = res.scalars().all()
    counts = {-1: 0, 0: 0, 1: 0}
    for e in events:
        counts[e.value] = counts.get(e.value, 0) + 1
    return {"zone_id": zone_id, "counts": counts, "total": sum(counts.values())}
