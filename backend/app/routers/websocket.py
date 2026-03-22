"""
WebSocket router — real-time price streams to the frontend.
"""

import asyncio
import json
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.services.binance_service import ws_manager

logger = logging.getLogger(__name__)
router = APIRouter()


@router.websocket("/ws/{symbol}")
async def websocket_price_stream(websocket: WebSocket, symbol: str):
    """
    Real-time price stream for a symbol.
    Client connects → receives JSON ticks until disconnect.
    """
    await websocket.accept()
    symbol = symbol.lower()
    queue = ws_manager.subscribe(symbol)
    logger.info(f"WS client connected for {symbol}")

    try:
        while True:
            tick = await queue.get()
            await websocket.send_json(tick)
    except WebSocketDisconnect:
        logger.info(f"WS client disconnected from {symbol}")
    except Exception as e:
        logger.warning(f"WS error for {symbol}: {e}")
    finally:
        ws_manager.unsubscribe(symbol, queue)


@router.websocket("/ws/multi")
async def websocket_multi_stream(websocket: WebSocket):
    """
    Multi-symbol stream.  Client sends {"subscribe": ["btcusdt","ethusdt"]}
    and receives ticks for all subscribed symbols.
    """
    await websocket.accept()
    queues = {}

    async def reader():
        """Read client messages to manage subscriptions."""
        try:
            while True:
                data = await websocket.receive_json()
                symbols = data.get("subscribe", [])
                for sym in symbols:
                    sym = sym.lower()
                    if sym not in queues:
                        queues[sym] = ws_manager.subscribe(sym)
                        logger.info(f"Multi-WS subscribed to {sym}")
        except WebSocketDisconnect:
            pass

    async def writer():
        """Forward ticks from all subscribed queues."""
        while True:
            if not queues:
                await asyncio.sleep(0.1)
                continue
            for sym, q in list(queues.items()):
                try:
                    tick = q.get_nowait()
                    await websocket.send_json(tick)
                except asyncio.QueueEmpty:
                    pass
            await asyncio.sleep(0.05)  # ~20 FPS

    try:
        await asyncio.gather(reader(), writer())
    except Exception:
        pass
    finally:
        for sym, q in queues.items():
            ws_manager.unsubscribe(sym, q)
