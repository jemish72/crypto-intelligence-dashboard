"""
Technical indicator engine — pure pandas, no TA-Lib dependency.
Computes EMA, RSI, ATR, volume analysis on OHLCV DataFrames.
"""

import numpy as np
import pandas as pd
from typing import Tuple

from app.config import (
    EMA_FAST,
    EMA_SLOW,
    RSI_PERIOD,
    ATR_PERIOD,
    VOLUME_AVG_PERIOD,
    VOLUME_SPIKE_THRESHOLD,
)


# ──────────────────── EMA ────────────────────────────────────────────────────

def ema(series: pd.Series, period: int) -> pd.Series:
    """Exponential Moving Average."""
    return series.ewm(span=period, adjust=False).mean()


def add_emas(df: pd.DataFrame) -> pd.DataFrame:
    """Add EMA20 and EMA200 columns (or custom periods via config)."""
    df = df.copy()
    df["ema_fast"] = ema(df["close"], EMA_FAST)
    df["ema_slow"] = ema(df["close"], EMA_SLOW)
    return df


# ──────────────────── RSI ────────────────────────────────────────────────────

def rsi(series: pd.Series, period: int = RSI_PERIOD) -> pd.Series:
    """Relative Strength Index (Wilder's smoothing)."""
    delta = series.diff()
    gain = delta.where(delta > 0, 0.0)
    loss = -delta.where(delta < 0, 0.0)
    avg_gain = gain.ewm(alpha=1 / period, min_periods=period).mean()
    avg_loss = loss.ewm(alpha=1 / period, min_periods=period).mean()
    rs = avg_gain / avg_loss.replace(0, np.nan)
    return 100 - (100 / (1 + rs))


def add_rsi(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["rsi"] = rsi(df["close"])
    return df


# ──────────────────── ATR ────────────────────────────────────────────────────

def atr(df: pd.DataFrame, period: int = ATR_PERIOD) -> pd.Series:
    """Average True Range."""
    high = df["high"]
    low = df["low"]
    close = df["close"]
    prev_close = close.shift(1)
    tr = pd.concat([
        high - low,
        (high - prev_close).abs(),
        (low - prev_close).abs(),
    ], axis=1).max(axis=1)
    return tr.ewm(span=period, adjust=False).mean()


def add_atr(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["atr"] = atr(df)
    return df


# ──────────────────── Volume analysis ────────────────────────────────────────

def add_volume_analysis(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["vol_avg"] = df["volume"].rolling(VOLUME_AVG_PERIOD).mean()
    df["vol_ratio"] = df["volume"] / df["vol_avg"].replace(0, np.nan)
    df["vol_spike"] = df["vol_ratio"] > VOLUME_SPIKE_THRESHOLD
    return df


# ──────────────────── All-in-one ─────────────────────────────────────────────

def compute_all_indicators(df: pd.DataFrame) -> pd.DataFrame:
    """Attach every indicator to the DataFrame."""
    df = add_emas(df)
    df = add_rsi(df)
    df = add_atr(df)
    df = add_volume_analysis(df)
    return df


# ──────────────────── Helpers for signal logic ───────────────────────────────

def is_ema_rising(df: pd.DataFrame, col: str = "ema_fast", lookback: int = 3) -> bool:
    """True if the EMA has been rising for the last `lookback` bars."""
    if len(df) < lookback:
        return False
    vals = df[col].iloc[-lookback:]
    if vals.isna().any():
        return False
    return all(vals.diff().dropna() > 0)


def detect_resistance_break(df: pd.DataFrame, lookback: int = 20) -> bool:
    """Simple resistance breakout: close > highest high of prev `lookback` bars."""
    if len(df) < lookback + 1:
        return False
    prev_high = df["high"].iloc[-(lookback + 1):-1].max()
    current_close = df["close"].iloc[-1]
    return current_close > prev_high


def detect_support_level(df: pd.DataFrame, lookback: int = 20) -> float:
    """Swing low in the last `lookback` bars."""
    if len(df) < lookback:
        return df["low"].iloc[-1]
    return df["low"].iloc[-lookback:].min()


def detect_vcp(df: pd.DataFrame, lookback: int = 30) -> Tuple[bool, str]:
    """
    Detects Volatility Contraction Pattern (VCP).
    Looks for decreasing ATR and narrowing price ranges.
    """
    if len(df) < lookback:
        return False, "Insufficient data"
    
    recent = df.tail(lookback)
    
    # 1. ATR should be decreasing (volatility drying up)
    atr_slope = recent["atr"].iloc[-10:].diff().mean()
    vol_drying_up = atr_slope < 0
    
    # 2. Price range narrowing (High - Low)
    ranges = recent["high"] - recent["low"]
    range_slope = ranges.iloc[-10:].diff().mean()
    range_narrowing = range_slope < 0
    
    # 3. Tightness check: last 5 bars range vs average range
    avg_range = ranges.mean()
    last_5_avg_range = ranges.iloc[-5:].mean()
    is_tight = last_5_avg_range < (avg_range * 0.7)
    
    if vol_drying_up and range_narrowing and is_tight:
        return True, f"VCP Detected: Volatility drying up (Tightness: {last_5_avg_range/avg_range:.1f}x)"
    
    return False, "No contraction"
