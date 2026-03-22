import logging
import os
import asyncio
from typing import Optional
from telegram import Bot
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger(__name__)

class TelegramService:
    """Service to send crypto alerts to Telegram."""
    
    def __init__(self):
        self.token = os.getenv("TELEGRAM_BOT_TOKEN")
        self.chat_id = os.getenv("TELEGRAM_CHAT_ID")
        self.bot: Optional[Bot] = None
        
        if self.token:
            try:
                self.bot = Bot(token=self.token)
                logger.info("Telegram Bot initialized.")
            except Exception as e:
                logger.error(f"Failed to initialize Telegram Bot: {e}")

    async def send_message(self, text: str):
        """Send a text message to the configured chat ID."""
        if not self.bot or not self.chat_id:
            logger.warning("Telegram Bot or Chat ID not configured. Skipping alert.")
            return

        try:
            await self.bot.send_message(chat_id=self.chat_id, text=text, parse_mode='Markdown')
            logger.info(f"Telegram alert sent: {text[:50]}...")
        except Exception as e:
            logger.error(f"Error sending Telegram message: {e}")

    async def send_signal_alert(self, signal_data: dict):
        """Format and send a high-confidence signal alert."""
        symbol = signal_data.get("symbol", "Unknown")
        score = signal_data.get("score", 0)
        side = signal_data.get("signal_type", "NEUTRAL")
        summary = signal_data.get("summary", "")
        
        tp = signal_data.get("trade_plan")
        if not tp:
            # Check horizons if main plan is missing
            horizons = signal_data.get("horizons", {})
            for h in horizons.values():
                if h.get("trade_plan"):
                    tp = h["trade_plan"]
                    break

        emoji = "🚀" if side == "BUY" else "📉" if side == "SELL" else "⏳"
        
        message = (
            f"{emoji} *{symbol} SIGNAL ALERT* {emoji}\n\n"
            f"*Confidence:* {score}/100\n"
            f"*Action:* {side}\n"
            f"*Summary:* {summary}\n\n"
        )
        
        if tp:
            message += (
                f"🎯 *Trade Plan:*\n"
                f"• Entry: ${tp.get('entry')}\n"
                f"• Target: ${tp.get('target')}\n"
                f"• Stop Loss: ${tp.get('stop_loss')}\n"
                f"• RR Ratio: 1:{tp.get('rr_ratio')}\n"
            )
        
        message += f"\n🔗 [View Dashboard](http://localhost:5173/coin/{symbol})"
        
        await self.send_message(message)

# Singleton
telegram_service = TelegramService()
