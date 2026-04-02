"""
Background scanner — periodically updates signals for all tracked coins.
"""

import asyncio
import logging
import time
from typing import Dict

from app.config import DEFAULT_COINS
from app.services.signal_engine import generate_signal

logger = logging.getLogger(__name__)

class SignalScanner:
    def __init__(self):
        self._signals: Dict[str, dict] = {}
        self._last_run = 0
        self._is_running = False
        self._task = None

    def get_all_signals(self) -> Dict[str, dict]:
        return self._signals

    def get_signal(self, symbol: str) -> dict:
        return self._signals.get(symbol.upper())

    async def start(self):
        if self._is_running:
            return
        self._is_running = True
        self._task = asyncio.create_task(self._scan_loop())
        logger.info("🚀 Background Signal Scanner started")

    async def stop(self):
        self._is_running = False
        if self._task:
            self._task.cancel()
        logger.info("🛑 Background Signal Scanner stopped")

    async def _scan_loop(self):
        # Wait for server to be fully ready
        await asyncio.sleep(5)
        
        from app.services.binance_service import fetch_all_tickers_24h
        from app.services.whale_service import whale_service
        from app.services.news_service import news_service
        from app.database import get_db
        import json
        
        while self._is_running:
            try:
                start_time = time.time()
                
                # 1. Get ALL USDT pairs from WebSocket Stream (Google-Level Efficiency)
                from app.services.binance_service import ws_manager
                all_tickers = ws_manager.get_all_tickers_24h()
                
                # Fallback to REST if WS hasn't populated yet
                if not all_tickers:
                    from app.services.binance_service import fetch_all_tickers_24h
                    all_tickers = await fetch_all_tickers_24h()
                STABLES = {"USDC", "FDUSD", "TUSD", "USDP", "DAI", "BUSD", "EUR", "GBP", "AEUR", "ZAR"}
                
                usdt_pairs = []
                for t in all_tickers:
                    sym = t["symbol"]
                    if not sym.endswith("USDT"): continue
                    base = sym.replace("USDT", "")
                    if base in STABLES: continue
                    usdt_pairs.append(t)

                # Prioritize by volume and LIMIT to top 50 to avoid IP bans
                usdt_pairs.sort(key=lambda x: float(x.get("quoteVolume", 0)), reverse=True)
                all_symbols = [t["symbol"] for t in usdt_pairs][:50]
                
                logger.info(f"🔄 Robust Scan: Analyzing top {len(all_symbols)} coins in the background…")
                
                # 2. Continuous Worker Pool (Process 5 at a time)
                chunk_size = 5
                for i in range(0, len(all_symbols), chunk_size):
                    if not self._is_running: break
                    
                    chunk = all_symbols[i:i+chunk_size]
                    
                    # Parallel fetch for everything (Deep Scan)
                    whale_tasks = [whale_service.get_large_trades(sym) for sym in chunk]
                    news_tasks = [news_service.get_latest_news(sym) for sym in chunk]
                    
                    whale_results = await asyncio.gather(*whale_tasks)
                    news_results = await asyncio.gather(*news_tasks)
                    
                    signal_tasks = []
                    for j, sym in enumerate(chunk):
                        signal_tasks.append(generate_signal(
                            sym, 
                            large_trades=whale_results[j], 
                            latest_news=news_results[j]
                        ))
                        
                    results = await asyncio.gather(*signal_tasks, return_exceptions=True)
                    
                    # 3. Save to Database & Memory
                    db = await get_db()
                    try:
                        for j, (sym, res) in enumerate(zip(chunk, results)):
                            if not isinstance(res, Exception):
                                res["large_trades"] = whale_results[j]
                                res["latest_news"] = news_results[j]
                                res["scan_type"] = "DEEP"
                                
                                # Update memory cache
                                self._signals[sym] = res
                                
                                # Persist to DB
                                await db.execute(
                                    "INSERT OR REPLACE INTO signals (symbol, score, signal_type, data, updated_at) VALUES (?, ?, ?, ?, datetime('now'))",
                                    (sym, res["score"], res["signal_type"], json.dumps(res))
                                )
                            else:
                                logger.warning(f"Deep Scan failed for {sym}: {res}")
                        await db.commit()
                    finally:
                        await db.close()
                    
                    # Safe delay to avoid rate limits (Increased for God-Level safety)
                    await asyncio.sleep(2.0)

                self._last_run = time.time()
                duration = self._last_run - start_time
                logger.info(f"✅ Robust Market Scan complete in {duration:.1f}s")
                
                # Short break before next full cycle
                await asyncio.sleep(60)
                
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Robust Scanner error: {e}")
                await asyncio.sleep(10)
                
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Scanner loop error: {e}")
                await asyncio.sleep(10)

# Singleton
scanner = SignalScanner()
