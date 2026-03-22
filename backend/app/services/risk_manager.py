"""
Risk management module — enforces trading rules:
  • 2 % risk per trade
  • 4 % daily loss limit
  • Max 2 trades per coin per day
  • Cooldown after consecutive losses
"""

import logging
from datetime import datetime, timedelta

from app.config import (
    RISK_PER_TRADE,
    DAILY_LOSS_LIMIT,
    MAX_TRADES_PER_COIN,
    COOLDOWN_AFTER_LOSS,
)
from app.database import get_db

logger = logging.getLogger(__name__)


async def check_risk_rules(symbol: str, account_balance: float = 10000) -> dict:
    """
    Check all risk rules before allowing a new trade.
    Returns: {"allowed": bool, "reason": str, "details": {...}}
    """
    db = await get_db()
    try:
        today = datetime.utcnow().strftime("%Y-%m-%d")

        # 1) Daily loss check
        cursor = await db.execute(
            "SELECT COALESCE(SUM(pnl), 0) as daily_pnl FROM trades WHERE DATE(created_at) = ? AND result != 'OPEN'",
            (today,),
        )
        row = await cursor.fetchone()
        daily_pnl = float(row["daily_pnl"]) if row else 0
        daily_limit = account_balance * DAILY_LOSS_LIMIT

        if daily_pnl < -daily_limit:
            return {
                "allowed": False,
                "reason": f"Daily loss limit hit (${daily_pnl:.2f} / -${daily_limit:.2f})",
                "details": {"daily_pnl": daily_pnl, "daily_limit": -daily_limit},
            }

        # 2) Max trades per coin per day
        cursor = await db.execute(
            "SELECT COUNT(*) as count FROM trades WHERE symbol = ? AND DATE(created_at) = ?",
            (symbol.upper(), today),
        )
        row = await cursor.fetchone()
        coin_trades = int(row["count"]) if row else 0

        if coin_trades >= MAX_TRADES_PER_COIN:
            return {
                "allowed": False,
                "reason": f"Max {MAX_TRADES_PER_COIN} trades/day for {symbol} reached ({coin_trades})",
                "details": {"coin_trades_today": coin_trades},
            }

        # 3) Cooldown after loss
        cursor = await db.execute(
            """SELECT closed_at FROM trades
               WHERE symbol = ? AND result = 'LOSS'
               ORDER BY closed_at DESC LIMIT 1""",
            (symbol.upper(),),
        )
        row = await cursor.fetchone()
        if row and row["closed_at"]:
            last_loss_time = datetime.fromisoformat(row["closed_at"])
            cooldown_end = last_loss_time + timedelta(minutes=COOLDOWN_AFTER_LOSS)
            if datetime.utcnow() < cooldown_end:
                remaining = (cooldown_end - datetime.utcnow()).total_seconds() / 60
                return {
                    "allowed": False,
                    "reason": f"Cooldown active — {remaining:.0f} min remaining after last loss on {symbol}",
                    "details": {"cooldown_remaining_min": round(remaining)},
                }

        # 4) Position sizing
        risk_amount = account_balance * RISK_PER_TRADE

        return {
            "allowed": True,
            "reason": "All risk checks passed",
            "details": {
                "daily_pnl": round(daily_pnl, 2),
                "daily_limit": round(-daily_limit, 2),
                "coin_trades_today": coin_trades,
                "max_risk_amount": round(risk_amount, 2),
            },
        }

    finally:
        await db.close()


async def get_performance_stats(symbol: str = None) -> dict:
    """Performance statistics — optionally filtered by symbol."""
    db = await get_db()
    try:
        where = "WHERE result != 'OPEN'"
        params = ()
        if symbol:
            where += " AND symbol = ?"
            params = (symbol.upper(),)

        # Overall stats
        cursor = await db.execute(
            f"""SELECT
                COUNT(*) as total,
                SUM(CASE WHEN result = 'WIN' THEN 1 ELSE 0 END) as wins,
                SUM(CASE WHEN result = 'LOSS' THEN 1 ELSE 0 END) as losses,
                COALESCE(SUM(pnl), 0) as total_pnl,
                COALESCE(AVG(pnl), 0) as avg_pnl,
                COALESCE(AVG(rr_ratio), 0) as avg_rr,
                COALESCE(MAX(pnl), 0) as best_trade,
                COALESCE(MIN(pnl), 0) as worst_trade
            FROM trades {where}""",
            params,
        )
        row = await cursor.fetchone()

        total = int(row["total"]) if row["total"] else 0
        wins = int(row["wins"]) if row["wins"] else 0
        losses = int(row["losses"]) if row["losses"] else 0
        win_rate = (wins / total * 100) if total > 0 else 0

        # Calculate Max Drawdown
        cursor = await db.execute(
            f"SELECT pnl FROM trades {where} ORDER BY created_at ASC",
            params,
        )
        pnl_rows = await cursor.fetchall()
        
        max_drawdown = 0
        peak = 0
        cumulative_pnl = 0
        
        for p_row in pnl_rows:
            cumulative_pnl += float(p_row["pnl"])
            if cumulative_pnl > peak:
                peak = cumulative_pnl
            drawdown = peak - cumulative_pnl
            if drawdown > max_drawdown:
                max_drawdown = drawdown

        return {
            "total_trades": total,
            "wins": wins,
            "losses": losses,
            "win_rate": round(win_rate, 1),
            "total_pnl": round(float(row["total_pnl"]), 2),
            "avg_pnl": round(float(row["avg_pnl"]), 2),
            "avg_rr": round(float(row["avg_rr"]), 2),
            "best_trade": round(float(row["best_trade"]), 2),
            "worst_trade": round(float(row["worst_trade"]), 2),
            "max_drawdown": round(max_drawdown, 2),
            "symbol": symbol or "ALL",
        }

    finally:
        await db.close()
