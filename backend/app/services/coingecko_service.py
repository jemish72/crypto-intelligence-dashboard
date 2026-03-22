"""
CoinGecko service — free tier, no API key.
Used for supplementary market data (market cap, coin search, etc.)
"""

import logging
from typing import List, Optional

import aiohttp

from app.config import COINGECKO_BASE

logger = logging.getLogger(__name__)

# CoinGecko ID map cache (symbol -> coingecko_id)
_ID_MAP: dict = {}


async def _ensure_id_map():
    """Load coin list from CoinGecko (cached in-memory)."""
    global _ID_MAP
    if _ID_MAP:
        return
    url = f"{COINGECKO_BASE}/coins/list"
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(url) as resp:
                if resp.status == 200:
                    coins = await resp.json()
                    for c in coins:
                        sym = c.get("symbol", "").upper()
                        _ID_MAP[sym] = c["id"]
    except Exception as e:
        logger.warning(f"CoinGecko coin list failed: {e}")


def _symbol_to_id(symbol: str) -> Optional[str]:
    """Convert trading pair like BTCUSDT -> bitcoin (CoinGecko id)."""
    clean = symbol.upper().replace("USDT", "").replace("USD", "")
    return _ID_MAP.get(clean)


async def get_coin_data(symbol: str) -> dict:
    """Get coin market data from CoinGecko."""
    await _ensure_id_map()
    cg_id = _symbol_to_id(symbol)
    if not cg_id:
        return {}

    url = f"{COINGECKO_BASE}/coins/{cg_id}"
    params = {
        "localization": "false",
        "tickers": "false",
        "community_data": "false",
        "developer_data": "false",
    }
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(url, params=params) as resp:
                if resp.status != 200:
                    return {}
                data = await resp.json()
                market = data.get("market_data", {})
                return {
                    "name": data.get("name", ""),
                    "symbol": data.get("symbol", "").upper(),
                    "market_cap": market.get("market_cap", {}).get("usd", 0),
                    "total_volume": market.get("total_volume", {}).get("usd", 0),
                    "price_change_24h": market.get("price_change_percentage_24h", 0),
                    "price_change_7d": market.get("price_change_percentage_7d", 0),
                    "ath": market.get("ath", {}).get("usd", 0),
                    "ath_change": market.get("ath_change_percentage", {}).get("usd", 0),
                    "circulating_supply": market.get("circulating_supply", 0),
                    "max_supply": market.get("max_supply"),
                    "image": data.get("image", {}).get("small", ""),
                }
    except Exception as e:
        logger.warning(f"CoinGecko data failed for {symbol}: {e}")
        return {}


async def search_coins(query: str) -> List[dict]:
    """Search coins by name or symbol via CoinGecko."""
    url = f"{COINGECKO_BASE}/search"
    params = {"query": query}
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(url, params=params) as resp:
                if resp.status != 200:
                    return []
                data = await resp.json()
                coins = data.get("coins", [])[:15]
                return [
                    {
                        "id": c["id"],
                        "name": c["name"],
                        "symbol": c["symbol"].upper(),
                        "thumb": c.get("thumb", ""),
                        "market_cap_rank": c.get("market_cap_rank"),
                    }
                    for c in coins
                ]
    except Exception as e:
        logger.warning(f"CoinGecko search failed: {e}")
        return []


async def get_trending() -> List[dict]:
    """Get trending coins from CoinGecko."""
    url = f"{COINGECKO_BASE}/search/trending"
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(url) as resp:
                if resp.status != 200:
                    return []
                data = await resp.json()
                return [
                    {
                        "name": c["item"]["name"],
                        "symbol": c["item"]["symbol"].upper(),
                        "thumb": c["item"].get("thumb", ""),
                        "market_cap_rank": c["item"].get("market_cap_rank"),
                        "price_btc": c["item"].get("price_btc", 0),
                    }
                    for c in data.get("coins", [])[:10]
                ]
    except Exception as e:
        logger.warning(f"CoinGecko trending failed: {e}")
        return []
