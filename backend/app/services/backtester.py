import pandas as pd
from typing import List, Dict
from app.services.indicators import compute_all_indicators
from app.services.signal_engine import _score_trend, _score_momentum, _score_volume, _score_structure, _score_volatility
from app.config import SIGNAL_THRESHOLD, SCORE_WEIGHTS

async def backtest_strategy(df: pd.DataFrame, initial_balance: float = 10000, risk_per_trade: float = 0.02) -> Dict:
    """
    Simple backtest of the signal strategy on a dataframe of klines.
    Note: This is a simplified version that doesn't account for HTF alignment or Futures data.
    """
    df = compute_all_indicators(df)
    balance = initial_balance
    trades = []
    active_trade = None
    
    # We need at least 200 bars for EMA200
    for i in range(200, len(df)):
        current_bar = df.iloc[i]
        subset = df.iloc[:i+1]
        
        if active_trade:
            # Check for exit
            if active_trade["side"] == "BUY":
                if current_bar["low"] <= active_trade["stop_loss"]:
                    # Stop loss hit
                    pnl = -active_trade["risk_amount"]
                    balance += pnl
                    active_trade["exit_price"] = active_trade["stop_loss"]
                    active_trade["result"] = "LOSS"
                    active_trade["pnl"] = pnl
                    trades.append(active_trade)
                    active_trade = None
                elif current_bar["high"] >= active_trade["target"]:
                    # Target hit
                    pnl = active_trade["risk_amount"] * active_trade["rr_ratio"]
                    balance += pnl
                    active_trade["exit_price"] = active_trade["target"]
                    active_trade["result"] = "WIN"
                    active_trade["pnl"] = pnl
                    trades.append(active_trade)
                    active_trade = None
            continue

        # Check for entry signal
        trend_score, _ = _score_trend(subset)
        mom_score, _ = _score_momentum(subset)
        vol_score, _ = _score_volume(subset)
        struct_score, _ = _score_structure(subset)
        volat_score, _ = _score_volatility(subset)
        
        # Simplified total score (excluding HTF, Futures, and Sentiment for backtest)
        # We'll normalize the weights to 100
        available_weights = SCORE_WEIGHTS["trend"] + SCORE_WEIGHTS["momentum"] + SCORE_WEIGHTS["volume"] + SCORE_WEIGHTS["structure"] + SCORE_WEIGHTS["volatility"]
        total_score = (trend_score + mom_score + vol_score + struct_score + volat_score) * (100 / available_weights)
        
        if total_score >= SIGNAL_THRESHOLD:
            # Entry Signal (BUY)
            price = float(current_bar["close"])
            atr_val = float(current_bar["atr"])
            stop_loss = price - (1.5 * atr_val)
            risk_per_share = price - stop_loss
            target = price + (risk_per_share * 2.0)
            
            risk_amount = balance * risk_per_trade
            position_size = risk_amount / risk_per_share if risk_per_share != 0 else 0
            
            active_trade = {
                "symbol": "BACKTEST",
                "side": "BUY",
                "entry_price": price,
                "stop_loss": stop_loss,
                "target": target,
                "risk_amount": risk_amount,
                "position_size": position_size,
                "rr_ratio": 2.0,
                "entry_time": current_bar.name,
                "score": total_score
            }

    # Summary stats
    wins = [t for t in trades if t["result"] == "WIN"]
    losses = [t for t in trades if t["result"] == "LOSS"]
    win_rate = (len(wins) / len(trades) * 100) if trades else 0
    total_pnl = sum(t["pnl"] for t in trades)
    
    return {
        "total_trades": len(trades),
        "wins": len(wins),
        "losses": len(losses),
        "win_rate": round(win_rate, 2),
        "total_pnl": round(total_pnl, 2),
        "final_balance": round(balance, 2),
        "trades": trades
    }
