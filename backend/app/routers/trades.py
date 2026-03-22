"""
Trades & notes router — /save-trade, /notes, /trades, /performance
"""

import json
import logging
from typing import Optional

from fastapi import APIRouter, Query, HTTPException

from app.database import get_db
from app.models.schemas import TradeCreate, TradeUpdate, NoteCreate
from app.services.risk_manager import check_risk_rules, get_performance_stats

logger = logging.getLogger(__name__)
router = APIRouter()


# ──────────────────── Trades ─────────────────────────────────────────────────

@router.post("/save-trade")
async def save_trade(trade: TradeCreate):
    """Save a new trade entry after risk checks."""
    # Enforce RR >= 2
    if trade.rr_ratio < 2.0:
        raise HTTPException(status_code=400, detail="Rejected: Risk-reward ratio must be ≥ 1:2")

    # Risk rules
    risk = await check_risk_rules(trade.symbol)
    if not risk["allowed"]:
        raise HTTPException(status_code=403, detail=risk["reason"])

    db = await get_db()
    try:
        await db.execute(
            """INSERT INTO trades (symbol, side, entry_price, stop_loss, target, rr_ratio, position_size, score, notes)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                trade.symbol.upper(), trade.side, trade.entry_price,
                trade.stop_loss, trade.target, trade.rr_ratio,
                trade.position_size, trade.score, trade.notes,
            ),
        )
        await db.commit()
        return {"status": "saved", "risk_check": risk}
    finally:
        await db.close()


@router.put("/trades/{trade_id}")
async def update_trade(trade_id: int, update: TradeUpdate):
    """Update a trade result (close it)."""
    db = await get_db()
    try:
        fields = []
        values = []
        if update.result:
            fields.append("result = ?")
            values.append(update.result)
        if update.pnl is not None:
            fields.append("pnl = ?")
            values.append(update.pnl)
        if update.closed_at:
            fields.append("closed_at = ?")
            values.append(update.closed_at)
        elif update.result in ("WIN", "LOSS"):
            fields.append("closed_at = datetime('now')")

        if not fields:
            raise HTTPException(status_code=400, detail="Nothing to update")

        values.append(trade_id)
        sql = f"UPDATE trades SET {', '.join(fields)} WHERE id = ?"
        await db.execute(sql, tuple(values))
        await db.commit()
        return {"status": "updated"}
    finally:
        await db.close()


@router.get("/trades")
async def list_trades(symbol: Optional[str] = None, limit: int = Query(50, ge=1, le=200)):
    """List trades, optionally filtered by symbol."""
    db = await get_db()
    try:
        if symbol:
            cursor = await db.execute(
                "SELECT * FROM trades WHERE symbol = ? ORDER BY created_at DESC LIMIT ?",
                (symbol.upper(), limit),
            )
        else:
            cursor = await db.execute(
                "SELECT * FROM trades ORDER BY created_at DESC LIMIT ?",
                (limit,),
            )
        rows = await cursor.fetchall()
        return {"trades": [dict(r) for r in rows]}
    finally:
        await db.close()


@router.get("/performance")
async def performance(symbol: Optional[str] = None):
    """Performance statistics."""
    return await get_performance_stats(symbol)


# ──────────────────── Notes ──────────────────────────────────────────────────

@router.post("/notes")
async def save_note(note: NoteCreate):
    """Save a trading note / journal entry."""
    db = await get_db()
    try:
        await db.execute(
            "INSERT INTO notes (symbol, text, emotion, tag) VALUES (?, ?, ?, ?)",
            (note.symbol.upper(), note.text, note.emotion, note.tag),
        )
        await db.commit()
        return {"status": "saved"}
    finally:
        await db.close()


@router.get("/notes")
async def list_notes(symbol: Optional[str] = None, limit: int = Query(50, ge=1, le=200)):
    """List notes, optionally filtered by symbol."""
    db = await get_db()
    try:
        if symbol:
            cursor = await db.execute(
                "SELECT * FROM notes WHERE symbol = ? ORDER BY created_at DESC LIMIT ?",
                (symbol.upper(), limit),
            )
        else:
            cursor = await db.execute(
                "SELECT * FROM notes ORDER BY created_at DESC LIMIT ?",
                (limit,),
            )
        rows = await cursor.fetchall()
        return {"notes": [dict(r) for r in rows]}
    finally:
        await db.close()


@router.delete("/notes/{note_id}")
async def delete_note(note_id: int):
    db = await get_db()
    try:
        await db.execute("DELETE FROM notes WHERE id = ?", (note_id,))
        await db.commit()
        return {"status": "deleted"}
    finally:
        await db.close()
