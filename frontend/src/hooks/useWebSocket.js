/**
 * useWebSocket hook — manages a Binance price stream for a symbol.
 */
import { useState, useEffect, useRef, useCallback } from 'react';

export default function useWebSocket(symbol) {
  const [price, setPrice] = useState(null);
  const [tick, setTick] = useState(null);
  const wsRef = useRef(null);

  const connect = useCallback(() => {
    if (!symbol) return;
    const ws = new WebSocket(`ws://localhost:8000/ws/${symbol.toLowerCase()}`);
    ws.onmessage = (e) => {
      const data = JSON.parse(e.data);
      setPrice(data.price);
      setTick(data);
    };
    ws.onerror = () => {};
    ws.onclose = () => {
      // Reconnect after 3s
      setTimeout(() => connect(), 3000);
    };
    wsRef.current = ws;
  }, [symbol]);

  useEffect(() => {
    setPrice(null);
    setTick(null);
    connect();
    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, [symbol, connect]);

  // Only return price/tick if it matches the current symbol
  const isCorrectSymbol = tick?.symbol?.toLowerCase() === symbol?.toLowerCase();
  const currentPrice = isCorrectSymbol ? price : null;
  const currentTick = isCorrectSymbol ? tick : null;

  return { price: currentPrice, tick: currentTick };
}
