"""
Binance data service — REST + WebSocket helpers.
All public endpoints, no API key required.
"""

import asyncio
import json
import logging
from typing import Dict, List, Optional

import aiohttp
import pandas as pd

from app.config import BINANCE_REST_BASE, BINANCE_WS_BASE

logger = logging.getLogger(__name__)

# Simple TTL Cache
_CACHE = {}

def _get_from_cache(key: str, ttl: int = 60):
    """Get item from cache if not expired."""
    import time
    if key in _CACHE:
        val, expiry = _CACHE[key]
        if time.time() < expiry:
            return val
    return None

def _set_to_cache(key: str, val, ttl: int = 60):
    """Set item to cache with expiry."""
    import time
    _CACHE[key] = (val, time.time() + ttl)


# ─────────────────────── REST helpers ────────────────────────────────────────

async def fetch_klines(
    symbol: str,
    interval: str = "1h",
    limit: int = 300,
) -> pd.DataFrame:
    """Fetch OHLCV klines from Binance public REST API."""
    cache_key = f"klines_{symbol}_{interval}_{limit}"
    cached = _get_from_cache(cache_key, ttl=30)  # 30s cache for klines
    if cached is not None:
        return cached

    url = f"{BINANCE_REST_BASE}/api/v3/klines"
    params = {"symbol": symbol.upper(), "interval": interval, "limit": limit}
    async with aiohttp.ClientSession() as session:
        async with session.get(url, params=params) as resp:
            if resp.status != 200:
                text = await resp.text()
                logger.error(f"Binance klines error {resp.status}: {text}")
                return pd.DataFrame()
            data = await resp.json()

    cols = [
        "open_time", "open", "high", "low", "close", "volume",
        "close_time", "quote_volume", "trades", "taker_buy_base",
        "taker_buy_quote", "ignore",
    ]
    df = pd.DataFrame(data, columns=cols)
    for c in ["open", "high", "low", "close", "volume", "quote_volume", "taker_buy_base", "taker_buy_quote"]:
        df[c] = df[c].astype(float)
    df["open_time"] = pd.to_datetime(df["open_time"], unit="ms")
    df["close_time"] = pd.to_datetime(df["close_time"], unit="ms")
    
    _set_to_cache(cache_key, df, ttl=30)
    return df


async def fetch_ticker_24h(symbol: str) -> dict:
    """24-hour ticker statistics."""
    url = f"{BINANCE_REST_BASE}/api/v3/ticker/24hr"
    params = {"symbol": symbol.upper()}
    async with aiohttp.ClientSession() as session:
        async with session.get(url, params=params) as resp:
            if resp.status != 200:
                return {}
            return await resp.json()


async def fetch_price(symbol: str) -> float:
    """Current price."""
    url = f"{BINANCE_REST_BASE}/api/v3/ticker/price"
    params = {"symbol": symbol.upper()}
    async with aiohttp.ClientSession() as session:
        async with session.get(url, params=params) as resp:
            if resp.status != 200:
                return 0.0
            data = await resp.json()
            return float(data.get("price", 0))


async def fetch_order_book(symbol: str, limit: int = 100) -> dict:
    """Fetch current order book depth (bids/asks)."""
    url = f"{BINANCE_REST_BASE}/api/v3/depth"
    params = {"symbol": symbol.upper(), "limit": limit}
    async with aiohttp.ClientSession() as session:
        async with session.get(url, params=params) as resp:
            if resp.status != 200:
                return {"bids": [], "asks": []}
            return await resp.json()


async def fetch_recent_trades(symbol: str, limit: int = 1000) -> List[dict]:
    """Fetch recent aggregated trades from Binance."""
    cache_key = f"trades_{symbol}_{limit}"
    cached = _get_from_cache(cache_key, ttl=10) # 10s cache
    if cached is not None:
        return cached
        
    url = f"{BINANCE_REST_BASE}/api/v3/aggTrades"
    params = {"symbol": symbol.upper(), "limit": limit}
    async with aiohttp.ClientSession() as session:
        async with session.get(url, params=params) as resp:
            if resp.status != 200:
                return []
            data = await resp.json()
            _set_to_cache(cache_key, data, ttl=10)
            return data


async def fetch_all_tickers() -> List[dict]:
    """All ticker prices — for search / coin list."""
    url = f"{BINANCE_REST_BASE}/api/v3/ticker/price"
    async with aiohttp.ClientSession() as session:
        async with session.get(url) as resp:
            if resp.status != 200:
                return []
            return await resp.json()


async def fetch_all_tickers_24h() -> List[dict]:
    """All 24h ticker stats with 30s cache."""
    cache_key = "all_tickers_24h"
    cached = _get_from_cache(cache_key, ttl=30)
    if cached is not None:
        return cached

    url = f"{BINANCE_REST_BASE}/api/v3/ticker/24hr"
    async with aiohttp.ClientSession() as session:
        async with session.get(url) as resp:
            if resp.status != 200:
                return []
            data = await resp.json()
            _set_to_cache(cache_key, data, ttl=30)
            return data


# ─────────────────── Futures public endpoints (no key) ───────────────────────

FUTURES_BASE = "https://fapi.binance.com"


async def fetch_open_interest(symbol: str) -> dict:
    """Open interest for a futures symbol."""
    cache_key = f"oi_{symbol}"
    cached = _get_from_cache(cache_key, ttl=60)
    if cached is not None:
        return cached

    url = f"{FUTURES_BASE}/fapi/v1/openInterest"
    params = {"symbol": symbol.upper()}
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(url, params=params) as resp:
                if resp.status != 200:
                    return {}
                data = await resp.json()
                _set_to_cache(cache_key, data, ttl=60)
                return data
    except Exception as e:
        logger.warning(f"OI fetch failed for {symbol}: {e}")
        return {}


async def fetch_funding_rate(symbol: str) -> dict:
    """Latest funding rate."""
    cache_key = f"funding_{symbol}"
    cached = _get_from_cache(cache_key, ttl=300) # 5m cache for funding
    if cached is not None:
        return cached

    url = f"{FUTURES_BASE}/fapi/v1/fundingRate"
    params = {"symbol": symbol.upper(), "limit": 1}
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(url, params=params) as resp:
                if resp.status != 200:
                    return {}
                data = await resp.json()
                res = data[0] if data else {}
                _set_to_cache(cache_key, res, ttl=300)
                return res
    except Exception as e:
        logger.warning(f"Funding rate fetch failed for {symbol}: {e}")
        return {}


async def fetch_liquidations(symbol: str, limit: int = 100) -> List[dict]:
    """Fetch recent liquidation orders from Binance Futures."""
    url = f"{FUTURES_BASE}/fapi/v1/allForceOrders"
    params = {"symbol": symbol.upper(), "limit": limit}
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(url, params=params) as resp:
                if resp.status != 200:
                    return []
                return await resp.json()
    except Exception as e:
        logger.warning(f"Liquidation fetch failed for {symbol}: {e}")
        return []


async def fetch_oi_history(symbol: str, period: str = "5m", limit: int = 30) -> List[dict]:
    """Open interest statistics history."""
    url = f"{FUTURES_BASE}/futures/data/openInterestHist"
    params = {"symbol": symbol.upper(), "period": period, "limit": limit}
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(url, params=params) as resp:
                if resp.status != 200:
                    return []
                return await resp.json()
    except Exception as e:
        logger.warning(f"OI history fetch failed for {symbol}: {e}")
        return []


# ─────────────────────── WebSocket manager ───────────────────────────────────

class BinanceWSManager:
    """Lightweight WebSocket price stream manager."""

    def __init__(self):
        self._connections: Dict[str, asyncio.Task] = {}
        self._latest: Dict[str, dict] = {}      # symbol -> latest tick
        self._subscribers: Dict[str, List] = {}  # symbol -> list of queues
        self._global_task: Optional[asyncio.Task] = None
        self._all_tickers_24h: List[dict] = []   # Cache for all 24h stats

    async def start_global_listener(self, symbols: List[str]):
        """Start individual listeners + the global ticker stream."""
        # Start global ticker stream (All symbols 24h stats)
        if not self._global_task:
            self._global_task = asyncio.create_task(self._stream_all_tickers())
            
        for symbol in symbols:
            self.subscribe(symbol)
        logger.info(f"Global Ticker Stream + Individual Price WebSockets started.")

    def get_price(self, symbol: str) -> Optional[float]:
        """Get the latest live price for a symbol."""
        tick = self._latest.get(symbol.lower())
        return tick["price"] if tick else None

    def subscribe(self, symbol: str) -> asyncio.Queue:
        """Subscribe to real-time price updates for a symbol."""
        symbol = symbol.lower()
        q: asyncio.Queue = asyncio.Queue(maxsize=100)
        self._subscribers.setdefault(symbol, []).append(q)
        # start stream if not running
        if symbol not in self._connections:
            self._connections[symbol] = asyncio.create_task(self._stream(symbol))
        return q

    def unsubscribe(self, symbol: str, queue: asyncio.Queue):
        symbol = symbol.lower()
        if symbol in self._subscribers:
            self._subscribers[symbol] = [
                q for q in self._subscribers[symbol] if q is not queue
            ]

    def get_latest(self, symbol: str) -> Optional[dict]:
        return self._latest.get(symbol.lower())

    async def _stream(self, symbol: str):
        """Connect to Binance mini-ticker stream."""
        import websockets
        url = f"{BINANCE_WS_BASE}/{symbol}@miniTicker"
        while True:
            try:
                # Add ping settings to prevent timeouts
                async with websockets.connect(
                    url, 
                    ping_interval=20, 
                    ping_timeout=20,
                    close_timeout=10
                ) as ws:
                    logger.info(f"WS connected: {symbol}")
                    async for msg in ws:
                        data = json.loads(msg)
                        tick = {
                            "symbol": data.get("s", symbol.upper()),
                            "price": float(data.get("c", 0)),
                            "high": float(data.get("h", 0)),
                            "low": float(data.get("l", 0)),
                            "volume": float(data.get("v", 0)),
                            "quote_volume": float(data.get("q", 0)),
                        }
                        self._latest[symbol] = tick
                        for q in self._subscribers.get(symbol, []):
                            try:
                                q.put_nowait(tick)
                            except asyncio.QueueFull:
                                pass
            except Exception as e:
                # If it's a 404, the symbol is likely invalid on this stream
                if "404" in str(e) or "rejected" in str(e).lower():
                    logger.warning(f"WS rejected for {symbol} (likely invalid symbol). Stopping retries.")
                    break
                logger.warning(f"WS error {symbol}: {e}, reconnecting in 5s …")
                await asyncio.sleep(5)

    async def _stream_all_tickers(self):
        """Connect to Binance global 24h ticker stream (!ticker@arr)."""
        import websockets
        url = f"{BINANCE_WS_BASE}/!ticker@arr"
        while True:
            try:
                async with websockets.connect(url, ping_interval=20, ping_timeout=20) as ws:
                    logger.info("🚀 Global Ticker WebSocket connected")
                    async for msg in ws:
                        data = json.loads(msg)
                        # Transform to match REST ticker format
                        transformed = []
                        for t in data:
                            transformed.append({
                                "symbol": t.get("s"),
                                "lastPrice": t.get("c"),
                                "priceChangePercent": t.get("P"),
                                "quoteVolume": t.get("q"),
                                "highPrice": t.get("h"),
                                "lowPrice": t.get("l"),
                            })
                        self._all_tickers_24h = transformed
            except Exception as e:
                logger.warning(f"Global Ticker WS error: {e}, reconnecting in 10s …")
                await asyncio.sleep(10)

    def get_all_tickers_24h(self) -> List[dict]:
        """Get the latest 24h stats from the global WS stream."""
        return self._all_tickers_24h

    async def shutdown(self):
        for task in self._connections.values():
            task.cancel()
        self._connections.clear()
        self._subscribers.clear()


# Singleton
ws_manager = BinanceWSManager()
