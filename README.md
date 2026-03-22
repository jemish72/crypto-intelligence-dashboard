# 🚀 Crypto Intelligence Dashboard

A personal, quant-grade crypto analysis platform built with **React** + **FastAPI** + **SQLite**.

Real-time signals, technical analysis, trade planning, and journaling — all powered by free Binance and CoinGecko APIs.

---

## 📁 Project Structure

```
crypto-dashboard/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI entry point
│   │   ├── config.py            # All configuration constants
│   │   ├── database.py          # SQLite async manager + schema
│   │   ├── models/
│   │   │   └── schemas.py       # Pydantic request/response models
│   │   ├── routers/
│   │   │   ├── signals.py       # /signal, /market-status, /coins, /search
│   │   │   ├── trades.py        # /save-trade, /notes, /performance
│   │   │   └── websocket.py     # WebSocket price streams
│   │   ├── services/
│   │   │   ├── binance_service.py   # Binance REST + WebSocket
│   │   │   ├── coingecko_service.py # CoinGecko free API
│   │   │   ├── indicators.py       # EMA, RSI, ATR, Volume (pandas)
│   │   │   ├── signal_engine.py    # 7-dimension scoring + trade plans
│   │   │   └── risk_manager.py     # Risk rules enforcement
│   │   └── utils/
│   ├── data/                    # SQLite database lives here
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Sidebar.jsx
│   │   │   ├── TopBar.jsx
│   │   │   ├── ScoreGauge.jsx
│   │   │   ├── ScoreBreakdown.jsx
│   │   │   ├── PriceChart.jsx
│   │   │   ├── TradeBox.jsx
│   │   │   └── NotesPanel.jsx
│   │   ├── pages/
│   │   │   ├── Dashboard.jsx
│   │   │   ├── CoinPage.jsx
│   │   │   └── TradesPage.jsx
│   │   ├── hooks/
│   │   │   └── useWebSocket.js
│   │   ├── services/
│   │   │   └── api.js
│   │   ├── index.css
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
└── README.md
```

---

## ⚙️ Setup & Run

### Prerequisites
- **Python 3.10+**
- **Node.js 18+**
- **pip** & **npm**

### 1. Backend

```bash
# Navigate to backend
cd backend

# Create virtual environment
python3 -m venv venv
source venv/bin/activate   # macOS/Linux
# venv\Scripts\activate    # Windows

# Install dependencies
pip install -r requirements.txt

# Run the server
uvicorn app.main:app --reload --port 8000
```

The API will be at `http://localhost:8000` with docs at `http://localhost:8000/docs`.

### 2. Frontend

```bash
# Navigate to frontend
cd frontend

# Install dependencies
npm install

# Run dev server
npm run dev
```

The app will be at `http://localhost:5173`.

---

## 🔌 API Endpoints

| Endpoint | Method | Description |
|---|---|---|
| `/api/signal/{symbol}` | GET | Full analysis + signal + trade plan |
| `/api/market-status` | GET | BTC 4H market regime |
| `/api/coins` | GET | All tracked coins with prices |
| `/api/coins/top-signals` | GET | Top N coins by signal score |
| `/api/search?q=...` | GET | Search coins (Binance + CoinGecko) |
| `/api/trending` | GET | CoinGecko trending coins |
| `/api/save-trade` | POST | Save a trade (with risk checks) |
| `/api/trades` | GET | List all trades |
| `/api/trades/{id}` | PUT | Update/close a trade |
| `/api/notes` | POST | Save a trading note |
| `/api/notes` | GET | List notes |
| `/api/performance` | GET | Performance statistics |
| `/ws/{symbol}` | WS | Real-time price stream |

---

## 📊 Signal Scoring System (0-100)

| Dimension | Weight | What it measures |
|---|---|---|
| **Trend** | 20 | Price vs EMA200, EMA200 slope |
| **Momentum** | 15 | EMA20 direction, RSI zone (sweet spot: 45-60) |
| **Volume** | 15 | Volume ratio vs 20-bar average |
| **Structure** | 15 | Resistance break, candle body ratio |
| **HTF Alignment** | 15 | 4H trend confirmation |
| **Futures** | 10 | Open interest + funding rate |
| **Volatility** | 10 | ATR expansion/contraction |

**Signal emitted when score ≥ 70.**

---

## 🛡️ Risk Rules

- **2% risk per trade** (of account balance)
- **4% daily loss limit**
- **Max 2 trades per coin per day**
- **60-minute cooldown after a loss** (same coin)
- **Minimum 1:2 risk-reward ratio** (trades with RR < 2 are rejected)

---

## 🧠 Signal Logic

### BUY Conditions:
1. Price > EMA200 (uptrend confirmed)
2. EMA20 rising (momentum increasing)
3. RSI between 45-60 (not overbought, not oversold)
4. Volume > 1.5x average (conviction)
5. Breaking recent resistance
6. 4H timeframe aligned (HTF confirmation)

### Market Regime (BTC 4H):
- **Risk-On 🟢**: BTC above its 4H EMA200
- **Risk-Off 🔴**: BTC below its 4H EMA200

---

## 📝 Database Schema (SQLite)

### trades
| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| symbol | TEXT | Trading pair |
| side | TEXT | BUY or SELL |
| entry_price | REAL | Entry price |
| stop_loss | REAL | Stop loss level |
| target | REAL | Target price |
| rr_ratio | REAL | Risk-reward ratio |
| position_size | REAL | Position size |
| score | REAL | Signal score |
| result | TEXT | OPEN, WIN, or LOSS |
| pnl | REAL | Profit/loss |
| created_at | TEXT | Timestamp |

### notes
| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| symbol | TEXT | Related coin |
| text | TEXT | Note content |
| emotion | TEXT | calm, fomo, fear, greed, neutral |
| tag | TEXT | Category tag |
| created_at | TEXT | Timestamp |

### signals
| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| symbol | TEXT | Trading pair |
| score | REAL | Signal score |
| signal_type | TEXT | BUY, SELL, NEUTRAL |
| reason | TEXT | Human-readable reason |
| details | TEXT | JSON sub-scores |
| created_at | TEXT | Timestamp |

---

## 🌐 Data Sources (Free)

- **Binance** — REST API for klines, tickers, OI, funding rate; WebSocket for real-time prices
- **CoinGecko** — Coin search, market cap, trending, supplementary data

No API keys required. No paid services.
