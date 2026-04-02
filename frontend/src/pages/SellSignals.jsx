import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getCoins } from '../services/api';

/**
 * Sell Signals Page — focused exclusively on bearish breakdowns and shorting opportunities.
 */
export default function SellSignals() {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedHorizon, setSelectedHorizon] = useState(localStorage.getItem('market_horizon') || '1-4h');
    const [sortConfig, setSortConfig] = useState({ key: 'score', direction: 'asc' });

    const { data, isLoading: loading, isFetching, refetch: loadData } = useQuery({
        queryKey: ['coins'],
        queryFn: getCoins,
        refetchInterval: 60000,
    });

    const coins = data?.coins || [];

    const formatPrice = (p) => {
        if (p >= 1) return `$${p.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
        return `$${p.toFixed(6)}`;
    };

    const searchFilter = (c) => c.symbol.toLowerCase().includes(searchTerm.toLowerCase());

    const horizonMap = {
        '1-4h': 'intraday',
        '1-3d': 'short_term',
        '1-2w': 'mid_term',
        '1m+': 'long_term'
    };

    const activeSignals = coins
        .filter(c => {
            if (!c.horizons) return false;
            const api_key = horizonMap[selectedHorizon];
            const h = c.horizons[api_key];
            return h && h.outlook === 'Bearish';
        })
        .filter(searchFilter)
        .sort((a, b) => {
            const valA = a[sortConfig.key];
            const valB = b[sortConfig.key];
            if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
            if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
            return 0;
        });

    const handleHorizonChange = (h) => {
        setSelectedHorizon(h);
        localStorage.setItem('market_horizon', h);
    };

    const requestSort = (key) => {
        let direction = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    if (loading) {
        return (
            <div className="page">
                <div className="loading-container">
                    <div className="spinner" />
                    <div className="loading-text">Scanning for bearish breakdowns…</div>
                </div>
            </div>
        );
    }

    return (
        <div className="page">
            <div className="section-header">
                <div>
                    <h1 className="section-title" style={{ color: 'var(--red)' }}>📉 Active SELL Signals</h1>
                    <div className="section-subtitle">High-probability bearish setups and shorting opportunities</div>
                </div>
                <div style={{ display: 'flex', gap: '1rem' }}>
                    <div style={{ position: 'relative' }}>
                        <input
                            type="text"
                            placeholder="Search coins..."
                            className="search-input"
                            style={{ width: '220px', margin: 0, paddingLeft: '2.2rem' }}
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                        <span style={{ position: 'absolute', left: '0.8rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.5 }}>🔍</span>
                    </div>
                    <button
                        className={`btn btn-outline btn-sm ${isFetching ? 'loading' : ''}`}
                        onClick={() => loadData()}
                        disabled={isFetching}
                    >
                        ↻ Refresh
                    </button>
                </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', background: 'var(--bg-tertiary)', padding: '4px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                    {['1-4h', '1-3d', '1-2w', '1m+'].map(h => (
                        <button
                            key={h}
                            onClick={() => handleHorizonChange(h)}
                            style={{
                                padding: '0.4rem 0.8rem',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                borderRadius: 'var(--radius-sm)',
                                border: 'none',
                                cursor: 'pointer',
                                background: selectedHorizon === h ? 'var(--accent-primary)' : 'transparent',
                                color: selectedHorizon === h ? 'white' : 'var(--text-muted)',
                                transition: 'all 0.2s ease'
                            }}
                        >
                            {h}
                        </button>
                    ))}
                </div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                    {activeSignals.length} Bearish Breakdowns Found
                </div>
            </div>

            {activeSignals.length > 0 ? (
                <div className="card" style={{ padding: 0, overflow: 'hidden', border: '1px solid var(--red-glow)' }}>
                    <table className="market-table">
                        <thead>
                            <tr>
                                <th style={{ width: '25px', padding: '0.75rem 0', textAlign: 'center' }}>#</th>
                                <th onClick={() => requestSort('symbol')} style={{ cursor: 'pointer' }}>Asset</th>
                                <th onClick={() => requestSort('price')} style={{ cursor: 'pointer' }}>Price</th>
                                <th onClick={() => requestSort('change_24h')} style={{ cursor: 'pointer' }}>24h %</th>
                                <th onClick={() => requestSort('rsi')} style={{ cursor: 'pointer' }}>RSI</th>
                                <th onClick={() => requestSort('trend_strength')} style={{ cursor: 'pointer' }}>Trend</th>
                                <th>Horizons</th>
                                <th onClick={() => requestSort('score')} style={{ cursor: 'pointer' }}>Score</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {activeSignals.map((coin, i) => (
                                <tr key={coin.symbol} style={{ background: 'rgba(239, 68, 68, 0.05)' }}>
                                    <td style={{ textAlign: 'center', padding: '0.75rem 0', fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700 }}>{i + 1}</td>
                                    <td>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                            <img
                                                src={`https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/${coin.symbol.replace('USDT', '').toLowerCase()}.png`}
                                                alt=""
                                                style={{ width: '20px', height: '20px' }}
                                                onError={(e) => { e.target.src = 'https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/generic.png'; }}
                                            />
                                            <div style={{ fontWeight: 700 }}>{coin.symbol.replace('USDT', '')}</div>
                                        </div>
                                    </td>
                                    <td style={{ fontWeight: 700 }}>{formatPrice(coin.price)}</td>
                                    <td className={coin.change_24h >= 0 ? 'positive' : 'negative'}>
                                        {coin.change_24h >= 0 ? '+' : ''}{coin.change_24h.toFixed(2)}%
                                    </td>
                                    <td style={{ fontFamily: 'var(--font-mono)', color: coin.rsi > 70 ? 'var(--red)' : 'var(--text-primary)' }}>{coin.rsi}</td>
                                    <td style={{ fontFamily: 'var(--font-mono)', color: coin.trend_strength >= 0 ? 'var(--green)' : 'var(--red)' }}>
                                        {coin.trend_strength >= 0 ? '+' : ''}{coin.trend_strength}%
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', gap: '4px' }}>
                                            {coin.horizons && Object.values(coin.horizons).map((h, idx) => (
                                                <div key={idx} title={`${h.label}: ${h.outlook}`} style={{ width: '8px', height: '8px', borderRadius: '50%', background: h.outlook === 'Bullish' ? 'var(--green)' : h.outlook === 'Bearish' ? 'var(--red)' : 'var(--text-muted)' }} />
                                            ))}
                                        </div>
                                    </td>
                                    <td>
                                        <span className="score-badge low">{coin.score}</span>
                                    </td>
                                    <td>
                                        <Link to={`/coin/${coin.symbol}`} className="btn btn-danger btn-sm">
                                            Short Now
                                        </Link>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <div className="card" style={{ padding: '4rem', textAlign: 'center', border: '1px dashed var(--border-color)' }}>
                    <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🐻</div>
                    <div style={{ fontWeight: 700, fontSize: '1.2rem', color: 'var(--text-primary)', marginBottom: '0.5rem' }}>No Bearish Signals Found</div>
                    <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                        The market is currently not showing any high-probability SELL setups for the <span style={{ color: 'var(--accent-primary)', fontWeight: 700 }}>{selectedHorizon}</span> timeframe.
                    </div>
                </div>
            )}
        </div>
    );
}
