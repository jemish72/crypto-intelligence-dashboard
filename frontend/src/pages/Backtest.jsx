import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { Link } from 'react-router-dom';

const API_BASE = 'http://localhost:8000/api';

export default function Backtest() {
    const [symbol, setSymbol] = useState('BTCUSDT');
    const [limit, setLimit] = useState(500);
    const [isScanning, setIsScanning] = useState(false);

    const { data, isLoading, isError, refetch } = useQuery({
        queryKey: ['backtest', symbol, limit],
        queryFn: async () => {
            const response = await axios.get(`${API_BASE}/backtest/${symbol.toUpperCase()}?limit=${limit}`);
            return response.data;
        },
        enabled: false,
    });

    const handleRunBacktest = () => {
        setIsScanning(true);
        refetch().finally(() => setIsScanning(false));
    };

    return (
        <div className="page">
            <header className="section-header">
                <div>
                    <h1 className="section-title">Strategy Backtester</h1>
                    <p className="section-subtitle">Validate the 7-dimension scoring engine against historical data</p>
                </div>
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                    <div style={{ position: 'relative' }}>
                        <input
                            type="text"
                            value={symbol}
                            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                            placeholder="Symbol (e.g. BTCUSDT)"
                            className="search-input"
                            style={{ width: '180px', paddingLeft: '2.2rem' }}
                        />
                        <span style={{ position: 'absolute', left: '0.8rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.5 }}>🪙</span>
                    </div>
                    <select
                        value={limit}
                        onChange={(e) => setLimit(Number(e.target.value))}
                        className="search-input"
                        style={{ width: '130px', paddingLeft: '1rem' }}
                    >
                        <option value={200}>200 Bars</option>
                        <option value={500}>500 Bars</option>
                        <option value={1000}>1000 Bars</option>
                    </select>
                    <button
                        onClick={handleRunBacktest}
                        className={`btn btn-primary ${isScanning ? 'loading' : ''}`}
                        disabled={isScanning || !symbol}
                        style={{ minWidth: '140px' }}
                    >
                        {isScanning ? 'Analyzing...' : '🚀 Run Backtest'}
                    </button>
                </div>
            </header>

            {!data && !isLoading && !isError && (
                <div className="card" style={{ padding: '4rem', textAlign: 'center', border: '1px dashed var(--border-color)', background: 'transparent' }}>
                    <div style={{ fontSize: '3.5rem', marginBottom: '1.5rem', opacity: 0.5 }}>🧪</div>
                    <h2 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '0.5rem' }}>Ready for Simulation</h2>
                    <p style={{ color: 'var(--text-muted)', maxWidth: '500px', margin: '0 auto' }}>
                        Select a trading pair and timeframe to see how the intelligence engine would have performed.
                        We use a strict 1:2 Risk-Reward ratio with 2% capital risk per trade.
                    </p>
                </div>
            )}

            {isLoading && (
                <div className="loading-container" style={{ minHeight: '300px' }}>
                    <div className="spinner" />
                    <div className="loading-text">Crunching historical klines & calculating indicators...</div>
                </div>
            )}

            {isError && (
                <div className="card" style={{ padding: '2rem', textAlign: 'center', border: '1px solid var(--red-glow)', background: 'var(--red-soft)' }}>
                    <p style={{ color: 'var(--red)', fontWeight: 600 }}>Failed to fetch data. Please ensure the symbol is correct (e.g., BTCUSDT).</p>
                </div>
            )}

            {data && (
                <div className="fade-in">
                    {/* Stats Grid */}
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                        gap: '1.25rem',
                        marginBottom: '2rem'
                    }}>
                        <div className="card">
                            <div className="card-title">Total Trades</div>
                            <div className="card-value" style={{ color: 'var(--accent-hover)' }}>{data.total_trades}</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>Executed Signals</div>
                        </div>
                        <div className="card">
                            <div className="card-title">Win Rate</div>
                            <div className="card-value" style={{ color: data.win_rate >= 50 ? 'var(--green)' : 'var(--yellow)' }}>
                                {data.win_rate}%
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                                {data.wins} Wins / {data.losses} Losses
                            </div>
                        </div>
                        <div className="card">
                            <div className="card-title">Net Profit</div>
                            <div className="card-value" style={{ color: data.total_pnl >= 0 ? 'var(--green)' : 'var(--red)' }}>
                                {data.total_pnl >= 0 ? '+' : ''}${data.total_pnl.toLocaleString()}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>Based on $10,000 Initial</div>
                        </div>
                        <div className="card">
                            <div className="card-title">Final Balance</div>
                            <div className="card-value">${data.final_balance.toLocaleString()}</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>Ending Equity</div>
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.5rem', alignItems: 'start' }}>
                        {/* Trade History */}
                        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                            <div style={{ padding: '1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Simulation Log</h3>
                                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>{symbol} • {limit} Bars</span>
                            </div>
                            <div className="table-container">
                                <table className="market-table">
                                    <thead>
                                        <tr>
                                            <th>Side</th>
                                            <th>Entry</th>
                                            <th>Exit</th>
                                            <th>Result</th>
                                            <th>PnL</th>
                                            <th>Score</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.trades.map((trade, i) => (
                                            <tr key={i}>
                                                <td>
                                                    <span className={`signal-badge ${trade.side.toLowerCase()}`} style={{ fontSize: '0.65rem' }}>
                                                        {trade.side}
                                                    </span>
                                                </td>
                                                <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>${trade.entry_price.toLocaleString()}</td>
                                                <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>${trade.exit_price.toLocaleString()}</td>
                                                <td>
                                                    <span className={`score-badge ${trade.result === 'WIN' ? 'high' : 'low'}`} style={{ fontSize: '0.65rem' }}>
                                                        {trade.result}
                                                    </span>
                                                </td>
                                                <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: trade.pnl >= 0 ? 'var(--green)' : 'var(--red)' }}>
                                                    {trade.pnl >= 0 ? '+' : ''}${trade.pnl.toFixed(2)}
                                                </td>
                                                <td>
                                                    <span className="score-badge medium" style={{ background: 'rgba(255,255,255,0.05)', border: 'none' }}>
                                                        {trade.score.toFixed(0)}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                        {data.trades.length === 0 && (
                                            <tr>
                                                <td colSpan="6" style={{ textAlign: 'center', padding: '4rem', color: 'var(--text-muted)' }}>
                                                    No high-probability signals (Score ≥ 70) were found in this period.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Strategy Info */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                            <div className="card">
                                <h3 style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: '1rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Strategy Parameters</h3>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                                        <span style={{ color: 'var(--text-secondary)' }}>Risk Per Trade</span>
                                        <span style={{ fontWeight: 700, color: 'var(--accent-hover)' }}>2.0%</span>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                                        <span style={{ color: 'var(--text-secondary)' }}>Reward Ratio</span>
                                        <span style={{ fontWeight: 700, color: 'var(--green)' }}>1:2 Fixed</span>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                                        <span style={{ color: 'var(--text-secondary)' }}>Stop Loss</span>
                                        <span style={{ fontWeight: 700 }}>1.5x ATR</span>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                                        <span style={{ color: 'var(--text-secondary)' }}>Signal Threshold</span>
                                        <span style={{ fontWeight: 700 }}>Score ≥ 70</span>
                                    </div>
                                </div>
                            </div>

                            <div className="card" style={{ background: 'rgba(99, 102, 241, 0.05)', border: '1px solid var(--accent-glow)' }}>
                                <h3 style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: '1rem', color: 'var(--accent-hover)' }}>Scoring Dimensions</h3>
                                <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                                    {['Trend (EMA200)', 'Momentum (EMA20 + RSI)', 'Volume Conviction', 'Market Structure', 'Volatility (ATR)'].map(item => (
                                        <li key={item} style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            <span style={{ color: 'var(--accent-primary)' }}>✓</span>
                                            <span style={{ color: 'var(--text-secondary)' }}>{item}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div style={{ padding: '1rem', borderRadius: 'var(--radius-md)', background: 'rgba(245, 158, 11, 0.05)', border: '1px solid rgba(245, 158, 11, 0.1)' }}>
                                <p style={{ fontSize: '0.75rem', color: 'var(--yellow)', lineHeight: '1.5' }}>
                                    <strong>Note:</strong> This simulation is performed on 1H klines. It does not include HTF (4H) alignment or Futures data filters used in the live dashboard.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
