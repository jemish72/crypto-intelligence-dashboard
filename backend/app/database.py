"""
SQLite database manager — async via aiosqlite.
Tables: trades, notes, signals
"""

import aiosqlite
from app.config import DB_PATH

SCHEMA = """
CREATE TABLE IF NOT EXISTS trades (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol      TEXT    NOT NULL,
    side        TEXT    NOT NULL DEFAULT 'BUY',
    entry_price REAL    NOT NULL,
    stop_loss   REAL    NOT NULL,
    target      REAL    NOT NULL,
    rr_ratio    REAL    NOT NULL,
    position_size TEXT  NOT NULL DEFAULT '2%',
    score       REAL    DEFAULT 0,
    result      TEXT    DEFAULT 'OPEN',       -- OPEN | WIN | LOSS
    pnl         REAL    DEFAULT 0,
    notes       TEXT    DEFAULT '',
    created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
    closed_at   TEXT
);

CREATE TABLE IF NOT EXISTS notes (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol     TEXT    NOT NULL,
    text       TEXT    NOT NULL,
    emotion    TEXT    DEFAULT 'neutral',      -- calm | fomo | fear | greed | neutral
    tag        TEXT    DEFAULT 'general',
    created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS signals (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol      TEXT    NOT NULL UNIQUE,
    score       REAL    NOT NULL,
    signal_type TEXT    NOT NULL,              -- BUY | SELL | NEUTRAL
    data        TEXT    NOT NULL,              -- Full JSON blob of the signal
    updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
"""


async def get_db() -> aiosqlite.Connection:
    """Return a new async connection (caller must close / use as context-mgr)."""
    db = await aiosqlite.connect(DB_PATH)
    db.row_factory = aiosqlite.Row
    return db


async def init_db():
    """Create tables if they don't exist."""
    db = await get_db()
    try:
        await db.executescript(SCHEMA)
        await db.commit()
    finally:
        await db.close()
