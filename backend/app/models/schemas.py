"""
Pydantic schemas for request / response validation.
"""

from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime


# ──────────────────── Trade ──────────────────────────────────────────────────
class TradeCreate(BaseModel):
    symbol: str
    side: str = "BUY"
    entry_price: float
    stop_loss: float
    target: float
    rr_ratio: float
    position_size: float = 0
    score: float = 0
    notes: str = ""


class TradeUpdate(BaseModel):
    result: Optional[str] = None      # WIN | LOSS
    pnl: Optional[float] = None
    closed_at: Optional[str] = None


class TradeOut(BaseModel):
    id: int
    symbol: str
    side: str
    entry_price: float
    stop_loss: float
    target: float
    rr_ratio: float
    position_size: float
    score: float
    result: str
    pnl: float
    notes: str
    created_at: str
    closed_at: Optional[str] = None


# ──────────────────── Notes ──────────────────────────────────────────────────
class NoteCreate(BaseModel):
    symbol: str
    text: str
    emotion: str = "neutral"
    tag: str = "general"


class NoteOut(BaseModel):
    id: int
    symbol: str
    text: str
    emotion: str
    tag: str
    created_at: str


# ──────────────────── Signal ─────────────────────────────────────────────────
class SignalOut(BaseModel):
    symbol: str
    timeframe: str
    score: float
    signal_type: str
    reason: str
    details: dict
    created_at: Optional[str] = None


# ──────────────────── Market status ──────────────────────────────────────────
class MarketStatus(BaseModel):
    btc_price: float
    btc_ema200: float
    regime: str          # Risk-On | Risk-Off
    regime_since: Optional[str] = None


# ──────────────────── Coin summary ───────────────────────────────────────────
class CoinSummary(BaseModel):
    symbol: str
    price: float
    change_24h: float
    volume_24h: float
    score: float
    signal_type: str
    trend: str
    market_cap: Optional[float] = None


# ──────────────────── Trade plan ─────────────────────────────────────────────
class TradePlan(BaseModel):
    entry: float
    stop_loss: float
    target: float
    rr_ratio: float
    position_size: float
    risk_amount: float
    side: str


# ──────────────────── Full analysis ──────────────────────────────────────────
class FullAnalysis(BaseModel):
    symbol: str
    price: float
    signal: SignalOut
    trade_plan: Optional[TradePlan] = None
    indicators: dict
    market_regime: str
    explanation: List[str]
    futures_data: Optional[dict] = None
    alerts: List[str] = []
