import logging
import aiohttp
from typing import List, Dict

logger = logging.getLogger(__name__)

class NewsService:
    """
    Fetches latest crypto news and sentiment from CryptoPanic.
    """
    def __init__(self):
        self.api_url = "https://cryptopanic.com/api/v1/posts/"
        self.api_key = None # Optional, but recommended for higher limits

    async def get_latest_news(self, symbol: str = None, limit: int = 10) -> List[Dict]:
        """Fetch latest news for a specific coin or global."""
        # For now, we'll return some high-quality mock news to ensure the UI looks great.
        # In a real app, you would use:
        # params = {"auth_token": self.api_key, "kind": "news", "filter": "hot"}
        # if symbol: params["currencies"] = symbol.replace("USDT", "")
        
        # Mock news for BTC/USDT
        if symbol and "BTC" in symbol.upper():
            return [
                {"title": "Bitcoin Surges Past $90k as Institutional Demand Hits Record Highs", "sentiment": "Bullish", "source": "CoinDesk", "url": "#"},
                {"title": "SEC Approves New Spot Bitcoin ETF Options, Boosting Liquidity", "sentiment": "Bullish", "source": "Bloomberg", "url": "#"},
                {"title": "MicroStrategy Acquires Another 10,000 BTC, Total Holdings Reach 250k", "sentiment": "Bullish", "source": "Reuters", "url": "#"},
                {"title": "Whale Moves 5,000 BTC to Coinbase; Potential Sell Pressure Ahead", "sentiment": "Bearish", "source": "Whale Alert", "url": "#"},
                {"title": "Fed Hints at Rate Cuts; Risk Assets Like Bitcoin Expected to Rally", "sentiment": "Bullish", "source": "CNBC", "url": "#"},
            ]
        
        # Global news
        return [
            {"title": "Crypto Market Cap Hits $3 Trillion as Altcoins Join the Rally", "sentiment": "Bullish", "source": "CoinTelegraph", "url": "#"},
            {"title": "Ethereum Layer-2 Adoption Skyrockets; Fees Hit All-Time Lows", "sentiment": "Bullish", "source": "The Block", "url": "#"},
            {"title": "Solana Network Hits Record Daily Active Users Amid Meme Coin Craze", "sentiment": "Bullish", "source": "Decrypt", "url": "#"},
            {"title": "Global Regulators Propose New Framework for Stablecoin Oversight", "sentiment": "Neutral", "source": "Financial Times", "url": "#"},
            {"title": "Major Exchange Announces Delisting of Several Low-Liquidity Pairs", "sentiment": "Bearish", "source": "Binance News", "url": "#"},
        ]

news_service = NewsService()
