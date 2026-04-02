/**
 * API service — all backend calls go through here.
 */

const API_BASE = 'http://127.0.0.1:8000/api';
const WS_BASE  = 'ws://127.0.0.1:8000';

async function fetchJSON(url, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000); // 15s timeout

  try {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      ...options,
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      const errorMsg = typeof err.detail === 'string' ? err.detail : JSON.stringify(err.detail);
      throw new Error(errorMsg || `API Error (${res.status})`);
    }
    return res.json();
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      throw new Error('Request timed out. The server might be busy.');
    }
    throw err;
  }
}

// ──────────── Signals / Analysis ────────────
export const getSignal       = (symbol) => fetchJSON(`${API_BASE}/signal/${symbol}`);
export const getMarketStatus = ()       => fetchJSON(`${API_BASE}/market-status`);
export const getCoins        = ()       => fetchJSON(`${API_BASE}/coins`);
export const getStablecoins  = ()       => fetchJSON(`${API_BASE}/stablecoins`);
export const getTopSignals   = (limit = 5) => fetchJSON(`${API_BASE}/coins/top-signals?limit=${limit}`);
export const searchCoins     = (q)      => fetchJSON(`${API_BASE}/search?q=${encodeURIComponent(q)}`);
export const getTrending     = ()       => fetchJSON(`${API_BASE}/trending`);
export const getWhaleFeed    = ()       => fetchJSON(`${API_BASE}/whale-feed`);

// ──────────── Trades ────────────
export const saveTrade   = (data) => fetchJSON(`${API_BASE}/save-trade`, { method: 'POST', body: JSON.stringify(data) });
export const updateTrade = (id, data) => fetchJSON(`${API_BASE}/trades/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const getTrades   = (symbol) => fetchJSON(`${API_BASE}/trades${symbol ? `?symbol=${symbol}` : ''}`);
export const getPerformance = (symbol) => fetchJSON(`${API_BASE}/performance${symbol ? `?symbol=${symbol}` : ''}`);

// ──────────── Notes ────────────
export const saveNote   = (data) => fetchJSON(`${API_BASE}/notes`, { method: 'POST', body: JSON.stringify(data) });
export const getNotes   = (symbol) => fetchJSON(`${API_BASE}/notes${symbol ? `?symbol=${symbol}` : ''}`);
export const deleteNote = (id) => fetchJSON(`${API_BASE}/notes/${id}`, { method: 'DELETE' });

// ──────────── WebSocket ────────────
export function createPriceStream(symbol, onTick) {
  const ws = new WebSocket(`${WS_BASE}/ws/${symbol.toLowerCase()}`);
  ws.onmessage = (e) => onTick(JSON.parse(e.data));
  ws.onerror   = (e) => console.warn('WS error:', e);
  return ws;
}
