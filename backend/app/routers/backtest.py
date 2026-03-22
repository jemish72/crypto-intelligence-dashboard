from fastapi import APIRouter, Query, HTTPException
from app.services.binance_service import fetch_klines
from app.services.backtester import backtest_strategy
from app.config import SIGNAL_TIMEFRAME

router = APIRouter()

@router.get("/backtest/{symbol}")
async def run_backtest(symbol: str, limit: int = Query(500, ge=200, le=1000)):
    """Run a backtest for a given symbol."""
    df = await fetch_klines(symbol, SIGNAL_TIMEFRAME, limit)
    if df.empty:
        raise HTTPException(status_code=404, detail="Symbol not found or no data available")
    
    results = await backtest_strategy(df)
    return results
