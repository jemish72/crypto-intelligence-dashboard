"""
Signal & analysis router — /signal/{symbol}, /market-status, /search, /coins
"""

import logging
import asyncio
from typing import Optional

from fastapi import APIRouter, Query

from app.services.signal_engine import generate_signal, get_market_regime
from app.services.scanner import scanner
from app.services.binance_service import fetch_ticker_24h, fetch_all_tickers, fetch_price
from app.services.coingecko_service import search_coins, get_coin_data, get_trending
from app.services.risk_manager import check_risk_rules
from app.config import DEFAULT_COINS

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/signal/{symbol}")
async def get_signal(symbol: str):
    """Full analysis + signal + trade plan for a coin."""
    symbol = symbol.upper()
    if not symbol.endswith("USDT"):
        symbol += "USDT"

    # Try to get from scanner first (instant)
    cached = scanner.get_signal(symbol)
    if cached:
        # Attach risk check (still fast)
        risk = await check_risk_rules(symbol)
        cached["risk_check"] = risk
        return cached

    # Try to get from Database (fallback)
    from app.database import get_db
    import json
    db = await get_db()
    try:
        row = await db.execute_fetchall("SELECT data FROM signals WHERE symbol = ?", (symbol,))
        if row:
            data = json.loads(row[0][0])
            risk = await check_risk_rules(symbol)
            data["risk_check"] = risk
            return data
    finally:
        await db.close()

    # 🐋 Whale & News Hub (New!)
    from app.services.whale_service import whale_service
    from app.services.news_service import news_service
    
    large_trades = await whale_service.get_large_trades(symbol)
    latest_news = await news_service.get_latest_news(symbol)

    # Fallback to fresh generation
    result = await generate_signal(symbol, large_trades=large_trades, latest_news=latest_news)

    # Attach risk check
    risk = await check_risk_rules(symbol)
    result["risk_check"] = risk

    # Attach CoinGecko supplementary data
    cg_data = await get_coin_data(symbol)
    result["coin_info"] = cg_data

    result["large_trades"] = large_trades
    result["latest_news"] = latest_news

    return result


@router.get("/market-status")
async def market_status():
    """BTC 4H market regime + overall status."""
    return await get_market_regime()


@router.get("/coins")
async def coin_list():
    # 1. Fetch all signals from Database (Robust)
    from app.database import get_db
    import json
    db = await get_db()
    db_signals = {}
    try:
        rows = await db.execute_fetchall("SELECT symbol, data FROM signals")
        for row in rows:
            db_signals[row[0]] = json.loads(row[1])
    finally:
        await db.close()
    
    # 2. Fetch all 24h tickers in ONE call (very fast)
    from app.services.binance_service import fetch_all_tickers_24h
    all_tickers = await fetch_all_tickers_24h()
    
    STABLES = {"USDC", "FDUSD", "TUSD", "USDP", "DAI", "BUSD", "EUR", "GBP", "AEUR", "ZAR"}
    
    results = []
    for ticker in all_tickers:
        sym = ticker["symbol"]
        if not sym.endswith("USDT"):
            continue
            
        # Filter out stablecoins / fiat pairs
        base = sym.replace("USDT", "")
        if base in STABLES:
            continue
            
        signal = db_signals.get(sym)
        
        score = 0
        sig_type = "NEUTRAL"
        rsi = 50
        volatility = 0
        trend_strength = 0
        horizons = {}
        large_trades = []
        latest_news = []
        scan_type = "PENDING"
        
        if signal:
            score = signal["score"]
            sig_type = signal["signal_type"]
            horizons = signal.get("horizons", {})
            large_trades = signal.get("large_trades", [])
            latest_news = signal.get("latest_news", [])
            scan_type = signal.get("scan_type", "DEEP")
            inds = signal.get("indicators", {})
            rsi = inds.get("rsi", 50)
            
            # Volatility as ATR % of price
            price = inds.get("price", 1)
            atr = inds.get("atr", 0)
            volatility = (atr / price * 100) if price > 0 else 0
            
            # Trend strength as % distance from EMA200
            ema200 = inds.get("ema200", price)
            trend_strength = ((price - ema200) / ema200 * 100) if ema200 > 0 else 0

        results.append({
            "symbol": sym,
            "price": float(ticker.get("lastPrice", 0)),
            "change_24h": float(ticker.get("priceChangePercent", 0)),
            "volume_24h": float(ticker.get("quoteVolume", 0)),
            "score": score,
            "signal_type": sig_type,
            "rsi": round(rsi, 1),
            "volatility": round(volatility, 2),
            "trend_strength": round(trend_strength, 2),
            "horizons": horizons,
            "large_trades": large_trades,
            "latest_news": latest_news,
            "scan_type": scan_type
        })

    # Sort by volume by default (no limit)
    results.sort(key=lambda x: x["volume_24h"], reverse=True)
    return {"coins": results}


@router.get("/stablecoins")
async def stablecoin_list():
    """List of stablecoins and fiat pairs."""
    from app.services.binance_service import fetch_all_tickers_24h
    all_tickers = await fetch_all_tickers_24h()
    
    STABLES = {"USDC", "FDUSD", "TUSD", "USDP", "DAI", "BUSD", "EUR", "GBP", "AEUR", "ZAR"}
    
    results = []
    for ticker in all_tickers:
        sym = ticker["symbol"]
        if not sym.endswith("USDT"):
            continue
            
        base = sym.replace("USDT", "")
        if base not in STABLES:
            continue

        results.append({
            "symbol": sym,
            "price": float(ticker.get("lastPrice", 0)),
            "change_24h": float(ticker.get("priceChangePercent", 0)),
            "volume_24h": float(ticker.get("quoteVolume", 0)),
        })

    results.sort(key=lambda x: x["volume_24h"], reverse=True)
    return {"coins": results}


@router.get("/coins/top-signals")
async def top_signals(limit: int = Query(5, ge=1, le=15)):
    """Top N coins by signal score."""
    all_signals = scanner.get_all_signals()
    
    scored = []
    for sym, res in all_signals.items():
        scored.append({
            "symbol": res["symbol"],
            "score": res["score"],
            "signal_type": res["signal_type"],
            "reason": res["reason"],
            "horizons": res.get("horizons", {}),
        })

    scored.sort(key=lambda x: x["score"], reverse=True)
    return {"top_signals": scored[:limit]}


@router.get("/search")
async def search(q: str = Query(..., min_length=1)):
    """Search coins (CoinGecko + Binance tickers)."""
    q_upper = q.upper()

    # Quick match in Binance tickers
    all_tickers = await fetch_all_tickers()
    binance_matches = [
        {"symbol": t["symbol"], "price": float(t["price"]), "source": "binance"}
        for t in all_tickers
        if q_upper in t["symbol"] and t["symbol"].endswith("USDT")
    ][:10]

    # CoinGecko search
    cg_results = await search_coins(q)

    return {
        "binance": binance_matches,
        "coingecko": cg_results,
    }


@router.get("/trending")
async def trending():
    """CoinGecko trending coins."""
    return {"trending": await get_trending()}
