import logging
import aiohttp
from typing import Optional, Dict
import math
from datetime import datetime

logger = logging.getLogger(__name__)

FEAR_GREED_API = "https://api.alternative.me/fng/"

_FNG_CACHE = {"data": None, "expiry": 0}

async def get_fear_greed_index() -> Optional[Dict]:
    """Fetch Fear & Greed Index from alternative.me API."""
    import time
    if _FNG_CACHE["data"] and time.time() < _FNG_CACHE["expiry"]:
        return _FNG_CACHE["data"]

    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(FEAR_GREED_API) as resp:
                if resp.status == 200:
                    data = await resp.json()
                    fng = data.get("data", [])[0]
                    res = {
                        "value": int(fng.get("value", 50)),
                        "label": fng.get("value_classification", "Neutral"),
                        "timestamp": fng.get("timestamp"),
                    }
                    _FNG_CACHE["data"] = res
                    _FNG_CACHE["expiry"] = time.time() + 3600 # 1 hour cache
                    return res
    except Exception as e:
        logger.warning(f"Fear & Greed Index fetch failed: {e}")
    return None

def get_bitcoin_rainbow_zone(price: float) -> Dict:
    """
    Calculate Bitcoin Rainbow Chart zone based on price and date.
    Formula: price = 10^(a * ln(days) + b)
    Simplified bands for visualization.
    """
    # Reference date: 2009-01-09
    start_date = datetime(2009, 1, 9)
    now = datetime.now()
    days = (now - start_date).days
    
    if days <= 0:
        return {"zone": "Unknown", "color": "#888"}

    # Coefficients for the logarithmic regression (approximate)
    # ln_price = 2.66 * ln(days) - 17.68
    ln_days = math.log(days)
    base_val = 2.66 * ln_days - 17.68
    fair_value = math.exp(base_val)
    
    # Define bands relative to fair value
    ratio = price / fair_value
    
    if ratio < 0.5:
        return {"zone": "Fire Sale", "color": "#00FF00", "label": "Basically a Gift"}
    elif ratio < 0.7:
        return {"zone": "Buy", "color": "#66FF66", "label": "BUY!"}
    elif ratio < 1.0:
        return {"zone": "Accumulate", "color": "#CCFFCC", "label": "Accumulate"}
    elif ratio < 1.3:
        return {"zone": "Still Cheap", "color": "#FFFFCC", "label": "Still Cheap"}
    elif ratio < 1.7:
        return {"zone": "Fair Value", "color": "#FFFF00", "label": "Hold"}
    elif ratio < 2.5:
        return {"zone": "Is this a Bubble?", "color": "#FFCC00", "label": "Is this a bubble?"}
    elif ratio < 3.5:
        return {"zone": "FOMO Intensifies", "color": "#FF9900", "label": "FOMO Intensifies"}
    elif ratio < 5.0:
        return {"zone": "Sell", "color": "#FF6600", "label": "Sell. Seriously, SELL!"}
    else:
        return {"zone": "Maximum Bubble Territory", "color": "#FF0000", "label": "Maximum Bubble Territory"}

async def get_market_sentiment(btc_price: float) -> Dict:
    """Get combined market sentiment data."""
    fng = await get_fear_greed_index()
    rainbow = get_bitcoin_rainbow_zone(btc_price)
    
    return {
        "fear_greed": fng,
        "rainbow": rainbow,
    }
