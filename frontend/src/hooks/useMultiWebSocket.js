import { useState, useEffect, useRef } from 'react';

/**
 * Hook for multiple Binance WebSockets (prices only).
 * @param {string[]} symbols - Array of symbols (e.g., ['BTCUSDT', 'ETHUSDT'])
 */
export default function useMultiWebSocket(symbols = []) {
    const [prices, setPrices] = useState({});
    const ws = useRef(null);

    useEffect(() => {
        if (!symbols || symbols.length === 0) return;

        const streams = symbols.map(s => `${s.toLowerCase()}@ticker`).join('/');
        const url = `wss://stream.binance.com:9443/ws/${streams}`;

        ws.current = new WebSocket(url);

        ws.current.onmessage = (event) => {
            const data = JSON.parse(event.data);
            if (data.s && data.c) {
                setPrices(prev => ({
                    ...prev,
                    [data.s]: parseFloat(data.c)
                }));
            }
        };

        ws.current.onerror = (err) => {
            console.error('Multi-WebSocket error:', err);
        };

        return () => {
            if (ws.current) {
                ws.current.close();
            }
        };
    }, [symbols.join(',')]);

    return prices;
}
