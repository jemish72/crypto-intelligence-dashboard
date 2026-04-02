"""
Application configuration constants.
No paid APIs — uses only Binance public + CoinGecko free tier.
"""

# ──────────────────── Binance (public, no API key needed) ────────────────────
BINANCE_REST_BASE = "https://api.binance.com"
BINANCE_WS_BASE   = "wss://stream.binance.com:9443/ws"

# ──────────────────── CoinGecko (free tier) ──────────────────────────────────
COINGECKO_BASE = "https://api.coingecko.com/api/v3"

# ──────────────────── Database ───────────────────────────────────────────────
import os
DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "crypto_intel.db")

# ──────────────────── Indicator defaults ─────────────────────────────────────
EMA_FAST   = 20
EMA_SLOW   = 200
RSI_PERIOD = 14
ATR_PERIOD = 14
VOLUME_AVG_PERIOD = 20
VOLUME_SPIKE_THRESHOLD = 2.5  # Increased for God-Tier conviction

# ──────────────────── Scoring weights (total = 100) ──────────────────────────
SCORE_WEIGHTS = {
    "trend":      10,
    "momentum":   10,
    "volume":     20,  # Increased for whale conviction
    "structure":  20,
    "htf":        30,  # Increased for absolute alignment
    "futures":    5,
    "volatility": 5,
}

SIGNAL_THRESHOLD = 90  # minimum score to generate a "God-Tier" signal

# ──────────────────── Risk management ────────────────────────────────────────
RISK_PER_TRADE     = 0.02   # 2 %
DAILY_LOSS_LIMIT   = 0.04   # 4 %
MAX_TRADES_PER_COIN = 2      # per day
COOLDOWN_AFTER_LOSS = 60     # minutes

# ──────────────────── Timeframes used ────────────────────────────────────────
TREND_TIMEFRAME  = "4h"
SIGNAL_TIMEFRAME = "1h"

# ──────────────────── Top coins to track by default ──────────────────────────
DEFAULT_COINS = [
    "BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT",
    "DOGEUSDT", "ADAUSDT", "AVAXUSDT", "DOTUSDT", "MATICUSDT",
    "LINKUSDT", "UNIUSDT", "ATOMUSDT", "LTCUSDT", "NEARUSDT",
    "APTUSDT", "ARBUSDT", "OPUSDT", "TIAUSDT", "SUIUSDT",
    "INJUSDT", "SEIUSDT", "FETUSDT", "RNDRUSDT", "AGIXUSDT",
    "STXUSDT", "IMXUSDT", "FILUSDT", "ICPUSDT", "HBARUSDT",
]
