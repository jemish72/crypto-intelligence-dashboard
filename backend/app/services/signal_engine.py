"""
Signal engine — scores a coin across 7 dimensions and emits BUY/SELL/NEUTRAL.

Scoring dimensions (total 100):
  Trend       20   — price vs EMA200, EMA200 slope
  Momentum    15   — EMA20 rising/falling, RSI zone
  Volume      15   — vol ratio vs average
  Structure   15   — resistance break, candle structure
  HTF align   15   — 4H trend aligns with 1H signal
  Futures     10   — OI change + funding rate
  Volatility  10   — ATR expansion/contraction

A signal is emitted when total score ≥ 70.
"""

import json
import logging
import asyncio
from typing import Tuple, List

import pandas as pd

from app.config import (
    SCORE_WEIGHTS,
    SIGNAL_THRESHOLD,
    TREND_TIMEFRAME,
    SIGNAL_TIMEFRAME,
    VOLUME_SPIKE_THRESHOLD,
)
from app.services.indicators import (
    compute_all_indicators,
    is_ema_rising,
    detect_resistance_break,
    detect_support_level,
)
from app.services.binance_service import (
    fetch_klines,
    fetch_open_interest,
    fetch_funding_rate,
    fetch_oi_history,
)
from app.services.sentiment_service import get_fear_greed_index, get_bitcoin_rainbow_zone

logger = logging.getLogger(__name__)

# Signal Cache
_SIGNAL_CACHE = {}

def _get_cached_signal(symbol: str, ttl: int = 30):
    import time
    if symbol in _SIGNAL_CACHE:
        val, expiry = _SIGNAL_CACHE[symbol]
        if time.time() < expiry:
            return val
    return None

def _set_cached_signal(symbol: str, val, ttl: int = 30):
    import time
    _SIGNAL_CACHE[symbol] = (val, time.time() + ttl)


# ──────────────────── Sub-scorers ────────────────────────────────────────────

def _score_trend(df: pd.DataFrame) -> Tuple[float, str]:
    """Score: 0-20.  Price vs EMA200 + EMA200 slope."""
    last = df.iloc[-1]
    reasons = []
    score = 0.0

    if last["close"] > last["ema_slow"]:
        score += 12
        reasons.append("Price above EMA200 (bullish)")
    else:
        reasons.append("Price below EMA200 (bearish)")

    # slope of EMA200 over last 5 bars
    slope = df["ema_slow"].iloc[-5:].diff().mean()
    if slope > 0:
        score += 8
        reasons.append("EMA200 rising")
    elif slope < 0:
        reasons.append("EMA200 falling")
    else:
        score += 4
        reasons.append("EMA200 flat")

    return min(score, SCORE_WEIGHTS["trend"]), " | ".join(reasons)


def _score_momentum(df: pd.DataFrame) -> Tuple[float, str]:
    """Score: 0-15.  EMA20 direction + RSI zone."""
    last = df.iloc[-1]
    score = 0.0
    reasons = []

    if is_ema_rising(df, "ema_fast", lookback=3):
        score += 8
        reasons.append("EMA20 rising (momentum up)")
    else:
        reasons.append("EMA20 not rising")

    rsi_val = last.get("rsi", 50)
    if 45 <= rsi_val <= 60:
        score += 7
        reasons.append(f"RSI {rsi_val:.1f} in sweet zone (45-60)")
    elif 30 <= rsi_val < 45:
        score += 4
        reasons.append(f"RSI {rsi_val:.1f} approaching oversold")
    elif 60 < rsi_val <= 70:
        score += 3
        reasons.append(f"RSI {rsi_val:.1f} mildly overbought")
    elif rsi_val > 70:
        score += 0
        reasons.append(f"RSI {rsi_val:.1f} overbought — caution")
    else:
        score += 2
        reasons.append(f"RSI {rsi_val:.1f} oversold")

    return min(score, SCORE_WEIGHTS["momentum"]), " | ".join(reasons)


def _score_volume(df: pd.DataFrame) -> Tuple[float, str]:
    """Score: 0-15.  Volume spike detection."""
    last = df.iloc[-1]
    score = 0.0
    reasons = []
    vol_ratio = last.get("vol_ratio", 1.0)

    if vol_ratio >= 2.0:
        score = 15
        reasons.append(f"Volume {vol_ratio:.1f}x average — strong spike")
    elif vol_ratio >= VOLUME_SPIKE_THRESHOLD:
        score = 12
        reasons.append(f"Volume {vol_ratio:.1f}x average — above threshold")
    elif vol_ratio >= 1.0:
        score = 7
        reasons.append(f"Volume {vol_ratio:.1f}x average — normal")
    else:
        score = 3
        reasons.append(f"Volume {vol_ratio:.1f}x average — below normal")

    return min(score, SCORE_WEIGHTS["volume"]), " | ".join(reasons)


def _score_order_book(depth: dict) -> Tuple[float, str]:
    """Score: 0-10.  Order Book Imbalance (Bids vs Asks)."""
    bids = depth.get("bids", [])
    asks = depth.get("asks", [])
    
    if not bids or not asks:
        return 5.0, "Order book data unavailable"
        
    # Sum up volume in top 50 levels
    bid_vol = sum(float(b[1]) for b in bids[:50])
    ask_vol = sum(float(a[1]) for a in asks[:50])
    
    if ask_vol == 0: return 10.0, "No sell walls detected"
    
    ratio = bid_vol / ask_vol
    score = 5.0
    
    if ratio >= 2.0:
        score = 10.0
        reason = f"Strong Buy Wall detected ({ratio:.1f}x more bids than asks)"
    elif ratio >= 1.5:
        score = 8.0
        reason = f"Bullish Imbalance ({ratio:.1f}x more bids)"
    elif ratio <= 0.5:
        score = 0.0
        reason = f"Heavy Sell Walls detected ({1/ratio:.1f}x more asks than bids)"
    elif ratio <= 0.7:
        score = 2.0
        reason = f"Bearish Imbalance ({1/ratio:.1f}x more asks)"
    else:
        score = 5.0
        reason = f"Order book balanced (Ratio: {ratio:.1f})"
        
    return score, reason


def _score_order_flow(df: pd.DataFrame) -> Tuple[float, str]:
    """Score: 0-10.  Order Flow Delta (CVD)."""
    if df.empty or "taker_buy_base" not in df.columns:
        return 5.0, "Order flow data unavailable"
        
    # Calculate Delta for each candle: Market Buys - Market Sells
    # Market Sells = Total Volume - Market Buys
    df["delta"] = df["taker_buy_base"] - (df["volume"] - df["taker_buy_base"])
    
    # Look at the last 5 candles for trend
    recent = df.tail(5)
    last_delta = recent.iloc[-1]["delta"]
    cvd_trend = recent["delta"].sum()
    
    # Price trend for divergence check
    price_change = df.iloc[-1]["close"] - df.iloc[-5]["close"]
    
    score = 5.0
    reasons = []
    
    if cvd_trend > 0 and price_change > 0:
        score = 10.0
        reasons.append(f"Strong Smart Money buying (CVD: +{cvd_trend:.1f})")
    elif cvd_trend < 0 and price_change > 0:
        score = 0.0
        reasons.append(f"⚠️ BULL TRAP: Price rising but Whales are selling (CVD: {cvd_trend:.1f})")
    elif cvd_trend > 0 and price_change < 0:
        score = 8.0
        reasons.append(f"Accumulation: Whales buying the dip (CVD: +{cvd_trend:.1f})")
    elif cvd_trend < 0 and price_change < 0:
        score = 2.0
        reasons.append(f"Aggressive selling (CVD: {cvd_trend:.1f})")
    else:
        reasons.append(f"Neutral order flow (CVD: {cvd_trend:.1f})")
        
    return score, reasons[0]


def _score_liquidations(liquidations: List[dict], current_price: float) -> Tuple[float, str]:
    """Score: 0-10.  Liquidation Clusters (Short Squeezes / Long Flushes)."""
    if not liquidations:
        return 5.0, "No recent liquidations detected"
        
    # Count liquidations in the last 1 hour (approx)
    buy_liqs = [l for l in liquidations if l.get("side") == "SELL"] # Longs being liquidated (Sell orders)
    sell_liqs = [l for l in liquidations if l.get("side") == "BUY"] # Shorts being liquidated (Buy orders)
    
    buy_vol = sum(float(l.get("origQty", 0)) * float(l.get("price", 0)) for l in buy_liqs)
    sell_vol = sum(float(l.get("origQty", 0)) * float(l.get("price", 0)) for l in sell_liqs)
    
    score = 5.0
    reasons = []
    
    if sell_vol > buy_vol * 3:
        score = 10.0
        reasons.append(f"🔥 SHORT SQUEEZE: Massive short liquidations detected (${sell_vol/1e3:.1f}k)")
    elif buy_vol > sell_vol * 3:
        score = 0.0
        reasons.append(f"⚠️ LONG FLUSH: Massive long liquidations detected (${buy_vol/1e3:.1f}k)")
    elif sell_vol > buy_vol * 1.5:
        score = 8.0
        reasons.append(f"Bullish Liquidity: Shorts are being squeezed (${sell_vol/1e3:.1f}k)")
    elif buy_vol > sell_vol * 1.5:
        score = 2.0
        reasons.append(f"Bearish Liquidity: Longs are being flushed (${buy_vol/1e3:.1f}k)")
    else:
        reasons.append("Liquidity balanced")
        
    return score, reasons[0]


def _score_structure(df: pd.DataFrame) -> Tuple[float, str]:
    """Score: 0-15.  Resistance break + candle body ratio."""
    score = 0.0
    reasons = []

    if detect_resistance_break(df, lookback=30): # Longer lookback for "big" breakouts
        score += 15
        reasons.append("Breaking major resistance (30-bar high)")
    elif detect_resistance_break(df, lookback=10):
        score += 8
        reasons.append("Breaking short-term resistance")
    else:
        reasons.append("No resistance break")

    # bullish candle body ratio (close-open vs high-low)
    last = df.iloc[-1]
    body = abs(last["close"] - last["open"])
    wick = last["high"] - last["low"]
    if wick > 0 and body / wick > 0.7:
        score += 5
        reasons.append("Strong bullish candle structure")
    elif wick > 0 and body / wick > 0.4:
        score += 2
        reasons.append("Decent candle structure")
    else:
        reasons.append("Weak candle structure")

    return min(score, SCORE_WEIGHTS["structure"]), " | ".join(reasons)


def _score_htf(df_4h: pd.DataFrame) -> Tuple[float, str]:
    """Score: 0-15.  Higher timeframe (4H) alignment."""
    last = df_4h.iloc[-1]
    score = 0.0
    reasons = []

    if last["close"] > last["ema_slow"]:
        score += 8
        reasons.append("4H close above EMA200 — trend aligned")
    else:
        reasons.append("4H close below EMA200 — trend misaligned")

    if is_ema_rising(df_4h, "ema_fast", lookback=3):
        score += 7
        reasons.append("4H EMA20 rising — momentum aligned")
    else:
        reasons.append("4H EMA20 not rising")

    return min(score, SCORE_WEIGHTS["htf"]), " | ".join(reasons)


def _score_futures(oi_data: dict, funding_data: dict) -> Tuple[float, str]:
    """Score: 0-10.  Open interest + funding rate."""
    score = 5.0  # neutral baseline
    reasons = []

    if oi_data:
        oi_value = float(oi_data.get("openInterest", 0))
        if oi_value > 0:
            reasons.append(f"OI: {oi_value:,.0f}")
            score += 2  # OI present is slightly positive
        else:
            reasons.append("OI data unavailable")
    else:
        reasons.append("No OI data")

    if funding_data:
        rate = float(funding_data.get("fundingRate", 0))
        if -0.01 <= rate <= 0.01:
            score += 3
            reasons.append(f"Funding rate {rate:.4f} — neutral (bullish)")
        elif rate > 0.03:
            score -= 3
            reasons.append(f"Funding rate {rate:.4f} — extreme positive (risky)")
        elif rate < -0.03:
            score -= 2
            reasons.append(f"Funding rate {rate:.4f} — extreme negative")
        else:
            score += 1
            reasons.append(f"Funding rate {rate:.4f}")
    else:
        reasons.append("No funding data")

    return max(0, min(score, SCORE_WEIGHTS["futures"])), " | ".join(reasons)

def _score_volatility(df: pd.DataFrame) -> Tuple[float, str]:
    """Score: 0-10.  ATR-based volatility assessment."""
    score = 5.0
    reasons = []

    atr_now = df["atr"].iloc[-1]
    atr_avg = df["atr"].iloc[-20:].mean()
    if atr_avg > 0:
        ratio = atr_now / atr_avg
        if 0.8 <= ratio <= 1.5:
            score = 10
            reasons.append(f"ATR ratio {ratio:.2f} — healthy volatility")
        elif ratio > 2.0:
            score = 3
            reasons.append(f"ATR ratio {ratio:.2f} — too volatile, caution")
        elif ratio < 0.5:
            score = 4
            reasons.append(f"ATR ratio {ratio:.2f} — low volatility, possible squeeze")
        else:
            score = 7
            reasons.append(f"ATR ratio {ratio:.2f} — moderate")
    else:
        reasons.append("ATR data insufficient")

    return min(score, SCORE_WEIGHTS["volatility"]), " | ".join(reasons)
def _score_sentiment(fng_data: dict) -> Tuple[float, str]:
    """Score modifier: -5 to +5 based on Fear & Greed Index."""
    if not fng_data:
        return 0.0, "No sentiment data"
    
    val = fng_data.get("value", 50)
    if val < 20:
        return 5.0, f"Extreme Fear ({val}) — contrarian bullish"
    elif val > 80:
        return -5.0, f"Extreme Greed ({val}) — contrarian bearish"
    elif val < 30:
        return 3.0, f"Fear ({val})"
    elif val > 70:
        return -3.0, f"Greed ({val})"
    
    return 0.0, f"Neutral sentiment ({val})"


def _gen_plain_english_summary(score: float, of_reason: str, liq_reason: str, trend_reason: str) -> Tuple[str, str]:
    """Generate a 1-sentence summary and risk level for non-technical users."""
    summary = "Neutral market conditions. Waiting for a clear move."
    risk = "Moderate"
    
    if score >= 85:
        risk = "Low"
        summary = "🚀 STRONG BREAKOUT: Whales are buying aggressively and the trend is very bullish."
    elif score >= 70:
        risk = "Moderate"
        if "Whales are buying" in of_reason:
            summary = "Whales are buying the dip—this is a high-probability entry."
        else:
            summary = "Bullish momentum is building. Price is breaking resistance."
    elif score <= 20:
        risk = "Extreme"
        summary = "🚨 CRASH WARNING: Massive selling detected. Avoid buying this coin."
    elif score <= 35:
        risk = "High"
        if "BULL TRAP" in of_reason:
            summary = "⚠️ BULL TRAP: Price is rising but whales are selling—be very careful."
        else:
            summary = "Bearish breakdown. Price is losing major support levels."
            
    return summary, risk


# ──────────────────── Main scoring entry point ───────────────────────────────

async def generate_signal(symbol: str, **kwargs) -> dict:
    """
    Full signal generation pipeline:
    1. Fetch 1H + 4H klines
    2. Compute indicators
    3. Score each dimension
    4. Build trade plan if score ≥ threshold
    """
    symbol = symbol.upper()
    cached = _get_cached_signal(symbol, ttl=30)
    if cached:
        return cached

    # 1. Fetch data concurrently
    explanation = []
    tasks = [
        fetch_klines(symbol, SIGNAL_TIMEFRAME, 300),
        fetch_klines(symbol, TREND_TIMEFRAME, 300),
        fetch_klines(symbol, "1d", 300),
        fetch_klines(symbol, "1w", 100),
        fetch_open_interest(symbol),
        fetch_funding_rate(symbol),
        get_fear_greed_index(),
    ]
    
    # Add BTC 4H fetch if not already scanning BTC
    if symbol != "BTCUSDT":
        tasks.append(fetch_klines("BTCUSDT", TREND_TIMEFRAME, 300))
    
    results = await asyncio.gather(*tasks)
    
    df_1h_raw, df_4h_raw, df_1d_raw, df_1w_raw, oi_data, funding_data, fng_data = results[:7]
    df_btc_4h_raw = results[7] if symbol != "BTCUSDT" else df_4h_raw

    if df_1h_raw.empty or df_4h_raw.empty or df_1d_raw.empty:
        return {
            "symbol": symbol,
            "score": 0,
            "signal_type": "NEUTRAL",
            "reason": "Insufficient data",
            "details": {},
            "indicators": {},
            "trade_plan": None,
            "explanation": ["Could not fetch kline data from Binance"],
            "alerts": [],
            "summary": "Data temporarily unavailable. Retrying...",
            "risk_level": "Moderate",
            "horizons": {},
        }

    # 2. Compute indicators for all timeframes
    df_1h = compute_all_indicators(df_1h_raw)
    last_1h = df_1h.iloc[-1]
    df_4h = compute_all_indicators(df_4h_raw)
    df_1d = compute_all_indicators(df_1d_raw)
    df_1w = compute_all_indicators(df_1w_raw) if not df_1w_raw.empty else pd.DataFrame()
    
    # 3. Determine Market Regime (BTC 4H vs EMA200)
    market_regime = "Unknown"
    if not df_btc_4h_raw.empty:
        df_btc_4h = compute_all_indicators(df_btc_4h_raw)
        last_btc = df_btc_4h.iloc[-1]
        btc_price = float(last_btc["close"])
        btc_ema200 = float(last_btc["ema_slow"])
        market_regime = "Risk-On 🟢" if btc_price > btc_ema200 else "Risk-Off 🔴"

    # Score each dimension (Intraday)
    trend_score, trend_reason     = _score_trend(df_1h)
    mom_score, mom_reason         = _score_momentum(df_1h)
    vol_score, vol_reason         = _score_volume(df_1h)
    struct_score, struct_reason   = _score_structure(df_1h)
    htf_score, htf_reason         = _score_htf(df_4h)
    fut_score, fut_reason         = _score_futures(oi_data, funding_data)
    volat_score, volat_reason     = _score_volatility(df_1h)
    sent_mod, sent_reason         = _score_sentiment(fng_data)

    total_score = (
        trend_score + mom_score + vol_score +
        struct_score + htf_score + fut_score + volat_score + sent_mod
    )
    # ──────────────────── Order Flow Delta (CVD) ─────────────────────────────
    of_score, of_reason = _score_order_flow(df_1h)
    total_score += of_score
    explanation.append(f"📊 Order Flow: {of_score}/10 — {of_reason}")

    # ──────────────────── Liquidation Analysis (Step 2) ──────────────────────
    from app.services.binance_service import fetch_liquidations
    liquidations = await fetch_liquidations(symbol)
    price_1h = float(last_1h["close"])
    liq_score, liq_reason = _score_liquidations(liquidations, price_1h)
    total_score += liq_score
    explanation.append(f"🔥 Liquidity: {liq_score}/10 — {liq_reason}")

    # ──────────────────── Order Book Imbalance (Step 2) ──────────────────────
    from app.services.binance_service import fetch_order_book
    depth = await fetch_order_book(symbol)
    ob_score, ob_reason = _score_order_book(depth)
    total_score += ob_score
    explanation.append(f"🧱 Order Book: {ob_score}/10 — {ob_reason}")

    # ──────────────────── Market Regime Discount (Step 4) ────────────────────
    regime = await get_market_regime()
    regime_label = regime.get("regime", "Neutral")
    regime_discount = 0
    
    if regime_label == "Extreme Bearish":
        regime_discount = 25
        explanation.append(f"⚠️ Market Regime: {regime_label} — Applying -25 penalty to protect capital.")
    elif regime_label == "Bearish":
        regime_discount = 15
        explanation.append(f"⚠️ Market Regime: {regime_label} — Applying -15 penalty.")
    elif regime_label == "Risk-Off":
        regime_discount = 10
        explanation.append(f"⚠️ Market Regime: {regime_label} — Applying -10 penalty.")
    
    total_score -= regime_discount

    # ──────────────────── Multi-Timeframe Alignment (Step 1) ─────────────────
    # A "BUY" signal should only trigger if the 1H trend aligns with the 1D trend
    alignment_score = 0
    alignment_reasons = []
    
    last_1h = df_1h.iloc[-1]
    last_1d = df_1d.iloc[-1]
    
    # Check if price is above EMA200 on both 1H and 1D
    h1_bullish = last_1h["close"] > last_1h["ema_slow"]
    d1_bullish = last_1d["close"] > last_1d["ema_slow"]
    
    if h1_bullish and d1_bullish:
        alignment_score = 10
        alignment_reasons.append("1H and 1D trends are ALIGNED (Bullish)")
    elif not h1_bullish and not d1_bullish:
        alignment_reasons.append("1H and 1D trends are ALIGNED (Bearish)")
    else:
        alignment_score = -15 # Penalty for trend mismatch
        alignment_reasons.append("1H and 1D trends are MISALIGNED — High risk of fake-out")
        
    total_score += alignment_score
    explanation.append(f"🔄 Trend Alignment: {alignment_score} — {' | '.join(alignment_reasons)}")

    total_score = max(0, min(100, total_score))

    # ──────────────────── Multi-Horizon Predictions ──────────────────────────
    
    # 1. Short-term (1-3 Days) — based on Daily (1D)
    st_score = 50
    if last_1d["close"] > last_1d["ema_slow"]: st_score += 20
    else: st_score -= 20
    
    if last_1d["rsi"] > 50: st_score += 15
    else: st_score -= 15
    
    if is_ema_rising(df_1d, "ema_fast", 3): st_score += 15
    else: st_score -= 15
    
    st_score = max(0, min(100, st_score))
    
    # Apply alignment penalty to horizons too
    if alignment_score < 0:
        st_score = max(0, st_score + alignment_score)

    # 2. Mid-term (1-2 Weeks) — based on Weekly (1W)
    mt_score = 50
    if not df_1w.empty:
        last_1w = df_1w.iloc[-1]
        if last_1w["close"] > last_1w["ema_slow"]: mt_score += 30
        else: mt_score -= 30
        
        if last_1w["rsi"] > 50: mt_score += 20
        else: mt_score -= 20
        
        mt_score = max(0, min(100, mt_score))

    # 3. Long-term (1 Month+) — Macro Structure
    lt_score = 50
    if not df_1w.empty:
        # Check for higher highs/lows on Weekly
        if df_1w["close"].iloc[-1] > df_1w["close"].iloc[-10]: lt_score += 25
        else: lt_score -= 25
        
        if df_1w["ema_slow"].iloc[-1] > df_1w["ema_slow"].iloc[-10]: lt_score += 25
        else: lt_score -= 25
        
        lt_score = max(0, min(100, lt_score))

    def _gen_tp(h_score, h_label, timeframe_df, rr=2.0):
        # Use inclusive thresholds: score >= 70 for BUY, score <= 30 for SELL
        if (h_score < 70 and h_score > 30) or timeframe_df.empty: return None
        side = "BUY" if h_score >= 70 else "SELL"
        
        last = timeframe_df.iloc[-1]
        price = last["close"]
        atr = last.get("atr", price * 0.02)
        
        # ──────────────────── Dynamic Volatility Scaling (Step 3) ────────────
        # Calculate volatility as % of price
        volat_pct = (atr / price) * 100
        
        # Base multiplier based on timeframe
        base_mult = 1.5 if h_label == "1-4 Hours" else 2.0 if h_label == "1-3 Days" else 3.0
        
        # Volatility adjustment: if volat_pct > 3% (high), widen the stop
        volat_adj = 1.0
        if volat_pct > 5.0: volat_adj = 1.5   # Very high volatility
        elif volat_pct > 3.0: volat_adj = 1.2 # High volatility
        elif volat_pct < 1.0: volat_adj = 0.8 # Low volatility
        
        # Regime adjustment: widen stops in Fearful markets
        regime_adj = 1.0
        if regime_label == "Extreme Bearish": regime_adj = 1.4
        elif regime_label == "Bearish": regime_adj = 1.2
        
        final_mult = base_mult * volat_adj * regime_adj
        stop_dist = atr * final_mult
        
        if side == "BUY":
            sl = price - stop_dist
            tp = price + (stop_dist * rr)
        else:
            sl = price + stop_dist
            tp = price - (stop_dist * rr)
        
        # ──────────────────── Dynamic Position Sizing (Step 3) ───────────────
        # Base sizing: 3-5% for Bullish, 1-2% for Bearish, 0.5-1% for Extreme Bearish
        pos_size = "3-5% of capital"
        if regime_label == "Extreme Bearish": pos_size = "0.5-1% of capital (PROTECT PRINCIPAL)"
        elif regime_label == "Bearish": pos_size = "1-2% of capital (REDUCED RISK)"
        
        return {
            "side": side,
            "entry": round(price, 6),
            "stop_loss": round(sl, 6),
            "target": round(tp, 6),
            "rr_ratio": rr,
            "position_size": pos_size,
            "horizon": h_label,
            "volatility_adj": round(final_mult, 2)
        }

    horizons = {
        "intraday": {
            "score": round(total_score, 0), 
            "label": "1-4 Hours", 
            "outlook": "Bullish" if total_score >= 70 else "Bearish" if total_score <= 30 else "Neutral",
            "trade_plan": _gen_tp(total_score, "1-4 Hours", df_1h, rr=1.5)
        },
        "short_term": {
            "score": round(st_score, 0), 
            "label": "1-3 Days", 
            "outlook": "Bullish" if st_score >= 70 else "Bearish" if st_score <= 30 else "Neutral",
            "trade_plan": _gen_tp(st_score, "1-3 Days", df_1d, rr=2.0)
        },
        "mid_term": {
            "score": round(mt_score, 0), 
            "label": "1-2 Weeks", 
            "outlook": "Bullish" if mt_score >= 70 else "Bearish" if mt_score <= 30 else "Neutral",
            "trade_plan": _gen_tp(mt_score, "1-2 Weeks", df_1w, rr=3.0)
        },
        "long_term": {
            "score": round(lt_score, 0), 
            "label": "1 Month+", 
            "outlook": "Bullish" if lt_score >= 70 else "Bearish" if lt_score <= 30 else "Neutral",
            "trade_plan": _gen_tp(lt_score, "1 Month+", df_1w, rr=5.0)
        },
    }

    details = {
        "trend":      {"score": round(trend_score, 1),  "max": SCORE_WEIGHTS["trend"],      "reason": trend_reason},
        "momentum":   {"score": round(mom_score, 1),    "max": SCORE_WEIGHTS["momentum"],   "reason": mom_reason},
        "volume":     {"score": round(vol_score, 1),    "max": SCORE_WEIGHTS["volume"],     "reason": vol_reason},
        "structure":  {"score": round(struct_score, 1), "max": SCORE_WEIGHTS["structure"],  "reason": struct_reason},
        "htf":        {"score": round(htf_score, 1),    "max": SCORE_WEIGHTS["htf"],        "reason": htf_reason},
        "futures":    {"score": round(fut_score, 1),    "max": SCORE_WEIGHTS["futures"],    "reason": fut_reason},
        "volatility": {"score": round(volat_score, 1),  "max": SCORE_WEIGHTS["volatility"], "reason": volat_reason},
        "sentiment":  {"score": round(sent_mod, 1),     "max": 5,                           "reason": sent_reason},
    }

    # Determine signal type
    signal_type = "NEUTRAL"
    if total_score >= SIGNAL_THRESHOLD:
        signal_type = "BUY"
    elif total_score <= 30:
        signal_type = "SELL"

    # Build explanation
    # explanation = [f"Overall Score: {total_score:.0f}/100"] # Already initialized
    explanation.insert(0, f"Overall Score: {total_score:.0f}/100")
    for dim, info in details.items():
        explanation.append(f"  {dim.title()}: {info['score']}/{info['max']} — {info['reason']}")

    # 🐋 Whale & News insights (passed from router if available)
    large_trades = kwargs.get("large_trades", [])
    latest_news = kwargs.get("latest_news", [])
    
    if large_trades:
        buys = len([t for t in large_trades if t["side"] == "BUY"])
        sells = len([t for t in large_trades if t["side"] == "SELL"])
        if buys > sells: explanation.append(f"🐋 Whale Activity: High accumulation detected ({buys} large buys).")
        elif sells > buys: explanation.append(f"🐋 Whale Activity: High distribution detected ({sells} large sells).")
        
    if latest_news:
        bullish_news = len([n for n in latest_news if n["sentiment"] == "Bullish"])
        if bullish_news >= 3: explanation.append(f"📰 News Sentiment: Strongly Bullish ({bullish_news} positive headlines).")

    # Extract key indicator values for the last bar
    last_1h = df_1h.iloc[-1]
    last_4h = df_4h.iloc[-1]
    indicators = {
        "price":      round(float(last_1h["close"]), 6),
        "ema20":      round(float(last_1h["ema_fast"]), 6),
        "ema200":     round(float(last_1h["ema_slow"]), 6),
        "rsi":        round(float(last_1h["rsi"]), 2),
        "atr":        round(float(last_1h["atr"]), 6),
        "vol_ratio":  round(float(last_1h["vol_ratio"]), 2),
        "vol_spike":  bool(last_1h["vol_spike"]),
        "ema20_4h":   round(float(last_4h["ema_fast"]), 6),
        "ema200_4h":  round(float(last_4h["ema_slow"]), 6),
        "rsi_4h":     round(float(last_4h["rsi"]), 2),
    }

    # Build trade plan if signal is BUY
    trade_plan = None
    if signal_type == "BUY":
        trade_plan = _build_trade_plan(df_1h, "BUY", score=total_score)
    elif signal_type == "SELL":
        trade_plan = _build_trade_plan(df_1h, "SELL", score=total_score)

    # Alerts
    alerts = _detect_alerts(df_1h, df_4h, oi_data)

    # Futures data
    futures_info = None
    if oi_data or funding_data:
        futures_info = {
            "open_interest": float(oi_data.get("openInterest", 0)) if oi_data else None,
            "funding_rate": float(funding_data.get("fundingRate", 0)) if funding_data else None,
            "funding_time": funding_data.get("fundingTime") if funding_data else None,
        }

    # Chart data (last 100 bars for frontend)
    chart_data = _extract_chart_data(df_1h)

    # Sentiment data
    sentiment_info = {
        "fear_greed": fng_data,
        "rainbow": get_bitcoin_rainbow_zone(indicators["price"]) if "BTC" in symbol else None
    }

    # ──────────────────── Simplified Intelligence (Step 5) ──────────────────
    summary, risk_level = _gen_plain_english_summary(total_score, of_reason, liq_reason, trend_reason)
    explanation.insert(0, f"💡 THE BOTTOM LINE: {summary}")

    res = {
        "symbol": symbol,
        "score": round(total_score, 1),
        "signal_type": signal_type,
        "reason": f"Score {total_score:.0f}/100 — {'Signal active' if total_score >= SIGNAL_THRESHOLD else 'Below threshold'}",
        "details": details,
        "indicators": indicators,
        "trade_plan": trade_plan,
        "explanation": explanation,
        "alerts": alerts,
        "futures_data": futures_info,
        "sentiment_data": sentiment_info,
        "chart_data": chart_data,
        "timeframe": SIGNAL_TIMEFRAME,
        "horizons": horizons,
        "market_regime": market_regime,
        "summary": summary,
        "risk_level": risk_level,
    }

    # ──────────────────── Telegram Alerts (Step 6) ───────────────────────────
    from app.services.telegram_service import telegram_service
    
    # Only alert for high-confidence signals
    if total_score >= 85 or total_score <= 15:
        # Simple anti-spam: only alert once every 4 hours per coin
        cache_key = f"alert_sent_{symbol}"
        if not _get_from_cache(cache_key, ttl=14400): # 4 hours
            asyncio.create_task(telegram_service.send_signal_alert(res))
            _set_cached_signal(cache_key, True, ttl=14400)

    _set_cached_signal(symbol, res, ttl=30)
    return res


# ──────────────────── Trade plan builder ─────────────────────────────────────

def _build_trade_plan(df: pd.DataFrame, side: str, account_balance: float = 10000, score: float = 0) -> dict:
    """Build a trade plan with entry, stop, target, and position sizing."""
    from app.config import RISK_PER_TRADE

    last = df.iloc[-1]
    price = float(last["close"])
    atr_val = float(last["atr"])
    swing_low = float(detect_support_level(df, lookback=20))

    # Dynamic RR based on score (higher score = bigger margin target)
    rr_target = 2.0
    if score >= 85:
        rr_target = 4.0  # Big margin for high confidence
    elif score >= 75:
        rr_target = 3.0

    if side == "BUY":
        # Stop: max(ATR-based, swing low)
        atr_stop = price - (1.5 * atr_val)
        stop_loss = max(atr_stop, swing_low)
        if stop_loss >= price:
            stop_loss = price * 0.97  # fallback 3%

        risk_per_share = price - stop_loss
        target = price + (risk_per_share * rr_target)
    else:
        # SELL logic (mirror)
        swing_high = df["high"].iloc[-20:].max()
        atr_stop = price + (1.5 * atr_val)
        stop_loss = min(atr_stop, float(swing_high))
        if stop_loss <= price:
            stop_loss = price * 1.03

        risk_per_share = stop_loss - price
        target = price - (risk_per_share * rr_target)

    risk_amount = account_balance * RISK_PER_TRADE
    position_size = risk_amount / abs(risk_per_share) if risk_per_share != 0 else 0
    rr_ratio = abs(target - price) / abs(risk_per_share) if risk_per_share != 0 else 0

    return {
        "entry": round(price, 6),
        "stop_loss": round(stop_loss, 6),
        "target": round(target, 6),
        "rr_ratio": round(rr_ratio, 2),
        "position_size": round(position_size, 4),
        "risk_amount": round(risk_amount, 2),
        "side": side,
    }


# ──────────────────── Alert detection ────────────────────────────────────────

def _detect_alerts(df_1h: pd.DataFrame, df_4h: pd.DataFrame, oi_data: dict) -> List[str]:
    """Detect notable events: EMA cross, breakout, volume spike, OI change."""
    alerts = []

    # EMA cross on 1H
    if len(df_1h) >= 2:
        prev = df_1h.iloc[-2]
        curr = df_1h.iloc[-1]
        if prev["ema_fast"] <= prev["ema_slow"] and curr["ema_fast"] > curr["ema_slow"]:
            alerts.append("🔔 EMA20/200 Golden Cross on 1H!")
        elif prev["ema_fast"] >= prev["ema_slow"] and curr["ema_fast"] < curr["ema_slow"]:
            alerts.append("⚠️ EMA20/200 Death Cross on 1H!")

    # Volume spike
    if df_1h.iloc[-1].get("vol_spike", False):
        alerts.append(f"📊 Volume spike detected ({df_1h.iloc[-1]['vol_ratio']:.1f}x average)")

    # Breakout
    if detect_resistance_break(df_1h, lookback=20):
        alerts.append("🚀 Price breaking 20-bar high resistance!")

    # RSI extremes
    rsi_val = df_1h.iloc[-1].get("rsi", 50)
    if rsi_val > 75:
        alerts.append(f"🔴 RSI overbought at {rsi_val:.1f}")
    elif rsi_val < 25:
        alerts.append(f"🟢 RSI oversold at {rsi_val:.1f}")

    return alerts


# ──────────────────── Chart data extractor ───────────────────────────────────

def _extract_chart_data(df: pd.DataFrame, bars: int = 100) -> list:
    """Extract OHLCV + indicator data for the frontend chart."""
    subset = df.tail(bars)
    result = []
    for _, row in subset.iterrows():
        result.append({
            "time": row["open_time"].isoformat() if hasattr(row["open_time"], "isoformat") else str(row["open_time"]),
            "open": round(float(row["open"]), 6),
            "high": round(float(row["high"]), 6),
            "low": round(float(row["low"]), 6),
            "close": round(float(row["close"]), 6),
            "volume": round(float(row["volume"]), 2),
            "ema20": round(float(row["ema_fast"]), 6) if pd.notna(row["ema_fast"]) else None,
            "ema200": round(float(row["ema_slow"]), 6) if pd.notna(row["ema_slow"]) else None,
            "rsi": round(float(row["rsi"]), 2) if pd.notna(row["rsi"]) else None,
            "atr": round(float(row["atr"]), 6) if pd.notna(row["atr"]) else None,
            "vol_ratio": round(float(row["vol_ratio"]), 2) if pd.notna(row["vol_ratio"]) else None,
        })
    return result


# ──────────────────── Market regime (BTC 4H) ────────────────────────────────

_REGIME_CACHE = {"data": None, "expiry": 0}

async def get_market_regime() -> dict:
    """Determine overall market regime from BTC 4H chart."""
    import time
    if _REGIME_CACHE["data"] and time.time() < _REGIME_CACHE["expiry"]:
        return _REGIME_CACHE["data"]

    df = await fetch_klines("BTCUSDT", "4h", 250)
    if df.empty:
        return {"btc_price": 0, "btc_ema200": 0, "regime": "Unknown"}

    df = compute_all_indicators(df)
    last = df.iloc[-1]
    price = float(last["close"])
    ema200 = float(last["ema_slow"])

    regime = "Risk-On 🟢" if price > ema200 else "Risk-Off 🔴"

    from app.services.sentiment_service import get_fear_greed_index
    fng = await get_fear_greed_index()

    res = {
        "btc_price": round(price, 2),
        "btc_ema200": round(ema200, 2),
        "regime": regime,
        "btc_rsi": round(float(last["rsi"]), 2),
        "btc_atr": round(float(last["atr"]), 2),
        "fear_greed": fng,
    }
    _REGIME_CACHE["data"] = res
    _REGIME_CACHE["expiry"] = time.time() + 30
    return res
