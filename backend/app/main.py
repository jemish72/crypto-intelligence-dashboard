"""
Crypto Intelligence Dashboard — FastAPI application entry point.
Run: uvicorn app.main:app --reload --port 8000
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import init_db
from app.routers import signals, trades, websocket, backtest
from app.services.scanner import scanner
from app.services.binance_service import ws_manager
from app.services import signal_engine
import os

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s │ %(levelname)-7s │ %(name)s │ %(message)s",
)
logger = logging.getLogger(__name__)


app = FastAPI(
    title="Crypto Intelligence Dashboard",
    description="Personal quant-grade crypto analysis engine",
    version="1.0.0",
)

@app.on_event("startup")
async def startup_event():
    """Startup: init DB."""
    import sys
    logger.info(f"SYS PATH: {sys.path}")
    logger.info("🚀 Starting Crypto Intelligence Dashboard …")
    await init_db()
    await scanner.start()
    
    # Start live whale listener
    from app.services.whale_service import whale_service
    await whale_service.start_global_listener()
    
    # Start global price listener
    from app.config import DEFAULT_COINS
    await ws_manager.start_global_listener(DEFAULT_COINS)

@app.on_event("shutdown")
async def shutdown_event():
    """Shutdown: close WS connections."""
    logger.info("🛑 Shutting down …")
    await scanner.stop()
    await ws_manager.shutdown()

# CORS — allow React dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount routers
app.include_router(signals.router, prefix="/api", tags=["Signals"])
app.include_router(trades.router,  prefix="/api", tags=["Trades"])
app.include_router(backtest.router, prefix="/api", tags=["Backtest"])
app.include_router(websocket.router, tags=["WebSocket"])


@app.get("/api/whale-feed")
async def get_whale_feed():
    from app.services.whale_service import whale_service
    feed = await whale_service.get_global_whale_feed(limit=20)
    return {"feed": feed}

@app.get("/debug/path")
async def debug_path():
    return {"path": signal_engine.__file__}


@app.get("/")
async def root():
    return {
        "name": "Crypto Intelligence Dashboard",
        "version": "1.0.0",
        "docs": "/docs",
        "endpoints": [
            "/api/signal/{symbol}",
            "/api/market-status",
            "/api/coins",
            "/api/coins/top-signals",
            "/api/search?q=...",
            "/api/save-trade",
            "/api/trades",
            "/api/notes",
            "/api/performance",
            "/api/whale-feed",
            "/ws/{symbol}",
        ],
    }
