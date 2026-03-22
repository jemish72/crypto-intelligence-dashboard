import logging
import asyncio
import json
import aiohttp
from typing import List, Dict

logger = logging.getLogger(__name__)

class WhaleService:
    """
    Monitors large trades (> $100k) and on-chain whale movements.
    """
    def __init__(self):
        self.large_trades = {} # symbol -> list of large trades
        self.whale_alerts = [] # global on-chain alerts
        self._ws_task = None

    async def get_large_trades(self, symbol: str, limit: int = 10) -> List[Dict]:
        """Fetch recent large trades (> $100k) from Binance REST API."""
        from app.services.binance_service import fetch_recent_trades
        
        try:
            # Fetch last 1000 aggregated trades (very fast)
            raw_trades = await fetch_recent_trades(symbol, limit=1000)
            if not raw_trades:
                return []
                
            large_trades = []
            for t in raw_trades:
                price = float(t["p"])
                qty = float(t["q"])
                amount_usd = price * qty
                
                if amount_usd >= 100000: # Only > $100k
                    large_trades.append({
                        "price": price,
                        "amount_usd": round(amount_usd, 2),
                        "side": "SELL" if t["m"] else "BUY", # m=True means buyer was maker (sell order)
                        "time": t["T"]
                    })
            
            # Sort by time (newest first)
            large_trades.sort(key=lambda x: x["time"], reverse=True)
            return large_trades[:limit]
            
        except Exception as e:
            logger.error(f"Error fetching whale trades for {symbol}: {e}")
            return []

    def __init__(self):
        self._global_feed = []
        self._max_feed_size = 50
        self._listener_task = None

    async def start_global_listener(self):
        """Start a background WebSocket listener for the top 10 coins."""
        if self._listener_task:
            return
            
        self._listener_task = asyncio.create_task(self._run_websocket_listener())
        logger.info("Global Whale WebSocket listener started.")

    async def _run_websocket_listener(self):
        """Connect to Binance WebSocket and listen for large trades."""
        import websockets
        import json
        
        # Top 10 symbols to track
        symbols = ["btcusdt", "ethusdt", "solusdt", "bnbusdt", "xrpusdt", "adausdt", "avaxusdt", "dotusdt", "linkusdt", "dogeusdt"]
        streams = "/".join([f"{s}@aggTrade" for s in symbols])
        url = f"wss://stream.binance.com:9443/stream?streams={streams}"
        
        while True:
            try:
                async with websockets.connect(url) as ws:
                    while True:
                        msg = await ws.recv()
                        data = json.loads(msg)
                        trade = data["data"]
                        
                        price = float(trade["p"])
                        qty = float(trade["q"])
                        amount_usd = price * qty
                        
                        if amount_usd >= 100000:
                            whale_trade = {
                                "symbol": trade["s"].replace("USDT", ""),
                                "price": price,
                                "amount_usd": round(amount_usd, 2),
                                "side": "SELL" if trade["m"] else "BUY",
                                "time": trade["T"]
                            }
                            
                            # Add to feed and keep size limited
                            self._global_feed.insert(0, whale_trade)
                            self._global_feed = self._global_feed[:self._max_feed_size]
                            
            except Exception as e:
                logger.error(f"Whale WebSocket error: {e}. Retrying in 5s...")
                await asyncio.sleep(5)

    async def get_global_whale_feed(self, limit: int = 20) -> List[Dict]:
        """Return the live, zero-gap whale feed from memory."""
        # If listener isn't running, start it
        if not self._listener_task:
            await self.start_global_listener()
            
        return self._global_feed[:limit]

    async def get_global_alerts(self, limit: int = 10) -> List[Dict]:
        """Get recent global on-chain whale alerts (mocked for now)."""
        return self.whale_alerts[:limit]

whale_service = WhaleService()
