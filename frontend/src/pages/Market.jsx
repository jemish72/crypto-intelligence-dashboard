import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getCoins } from '../services/api';

/**
 * Market Page — full list of all tracked coins in a table view.
 */
export default function Market() {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedHorizon, setSelectedHorizon] = useState(localStorage.getItem('market_horizon') || '1-4h');
    const [sortConfig, setSortConfig] = useState({ key: 'volume_24h', direction: 'desc' });
    const [signalFilter, setSignalFilter] = useState('BUY');
    const [buySortConfig, setBuySortConfig] = useState({ key: 'score', direction: 'desc' });

    const { data, isLoading: loading, error, isFetching, refetch: loadData } = useQuery({
        queryKey: ['coins'],
        queryFn: getCoins,
        refetchInterval: 60000, // Refresh every minute
    });

    const coins = data?.coins || [];

    const requestSort = (key) => {
        let direction = 'desc';
        if (sortConfig.key === key && sortConfig.direction === 'desc') {
            direction = 'asc';
        }
        setSortConfig({ key, direction });
    };

    const formatPrice = (p) => {
        if (p >= 1) return `$${p.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
        return `$${p.toFixed(6)}`;
    };

    const formatVolume = (v) => {
        if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
        if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
        return `$${v.toLocaleString()}`;
    };

    // Apply search to both lists
    const searchFilter = (c) => c.symbol.toLowerCase().includes(searchTerm.toLowerCase());

    // Map UI labels to API keys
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
            const targetOutlook = signalFilter === 'BUY' ? 'Bullish' : 'Bearish';
            return h && h.outlook === targetOutlook;
        })
        .filter(searchFilter)
        .sort((a, b) => {
            // For SELL signals, lower score is "better" (more bearish), but we use absolute score for sorting
            const valA = a[buySortConfig.key];
            const valB = b[buySortConfig.key];
            if (valA < valB) return buySortConfig.direction === 'asc' ? -1 : 1;
            if (valA > valB) return buySortConfig.direction === 'asc' ? 1 : -1;
            return 0;
        });

    const sortedCoins = [...coins].sort((a, b) => {
        if (a[sortConfig.key] < b[sortConfig.key]) {
            return sortConfig.direction === 'asc' ? -1 : 1;
        }
        if (a[sortConfig.key] > b[sortConfig.key]) {
            return sortConfig.direction === 'asc' ? 1 : -1;
        }
        return 0;
    });

    const filteredCoins = sortedCoins.filter(searchFilter);

    const handleHorizonChange = (h) => {
        setSelectedHorizon(h);
        localStorage.setItem('market_horizon', h);
    };

    if (loading) {
        return (
            <div className="page">
                <div className="loading-container">
                    <div className="spinner" />
                    <div className="loading-text">Scanning market for signals…</div>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="page">
                <div className="empty-state">
                    <div className="empty-state-icon">❌</div>
                    <div>Failed to scan market</div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                        {error.message || 'The server might be busy or unreachable.'}
                    </div>
                    <button className="btn btn-primary" style={{ marginTop: '1.5rem' }} onClick={loadData}>
                        Retry Scan
                    </button>
                </div>
            </div>
        );
    }

    const requestBuySort = (key) => {
        let direction = 'desc';
        if (buySortConfig.key === key && buySortConfig.direction === 'desc') {
            direction = 'asc';
        }
        setBuySortConfig({ key, direction });
    };

    return (
        <div className="page">
            <div className="section-header">
                <div>
                    <h1 className="section-title">Market Explorer</h1>
                    <div className="section-subtitle">Real-time analysis for all {coins.length} Binance USDT pairs</div>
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
                        style={{ minWidth: '110px' }}
                    >
                        {isFetching ? (
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <div className="spinner-sm" style={{ width: '12px', height: '12px', borderWeight: '2px' }} />
                                Refreshing
                            </span>
                        ) : (
                            <>↻ Refresh</>
                        )}
                    </button>
                </div>
            </div>

            {/* ℹ️ Compact Market Legend */}
            <div className="card" style={{ padding: '0.75rem 1rem', marginBottom: '1.5rem', background: 'rgba(255, 255, 255, 0.02)', border: '1px dashed var(--border-color)' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                    <div style={{ fontSize: '0.75rem' }}>
                        <span style={{ fontWeight: 700, color: 'var(--accent-hover)' }}>RSI:</span> <span style={{ color: 'var(--text-muted)' }}>&lt;30 Oversold, &gt;70 Overbought</span>
                    </div>
                    <div style={{ fontSize: '0.75rem' }}>
                        <span style={{ fontWeight: 700, color: 'var(--accent-hover)' }}>Trend:</span> <span style={{ color: 'var(--text-muted)' }}>% from EMA200 (Long-term)</span>
                    </div>
                    <div style={{ fontSize: '0.75rem' }}>
                        <span style={{ fontWeight: 700, color: 'var(--accent-hover)' }}>Volat:</span> <span style={{ color: 'var(--text-muted)' }}>Avg Daily Movement %</span>
                    </div>
                    <div style={{ fontSize: '0.75rem' }}>
                        <span style={{ fontWeight: 700, color: 'var(--accent-hover)' }}>Score:</span> <span style={{ color: 'var(--text-muted)' }}>70+ triggers BUY signal</span>
                    </div>
                </div>
            </div>

            {/* 🔥 Active Signals Section */}
            <div style={{ marginBottom: '2.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
                    <div>
                        <h2 className="section-title" style={{
                            color: signalFilter === 'BUY' ? 'var(--green)' : 'var(--red)',
                            fontSize: '1.2rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            marginBottom: '0.25rem'
                        }}>
                            {signalFilter === 'BUY' ? '🔥 Active BUY Signals' : '📉 Active SELL Signals'}
                        </h2>
                        <div className="section-subtitle">
                            {signalFilter === 'BUY' ? 'Coins with high scores and bullish setup' : 'Coins with low scores and bearish breakdown'}
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                        {/* Signal Type Toggle */}
                        <div style={{ display: 'flex', background: 'var(--bg-tertiary)', padding: '4px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                            {['BUY', 'SELL'].map(type => (
                                <button
                                    key={type}
                                    onClick={() => setSignalFilter(type)}
                                    style={{
                                        padding: '0.4rem 1rem',
                                        fontSize: '0.75rem',
                                        fontWeight: 800,
                                        borderRadius: 'var(--radius-sm)',
                                        border: 'none',
                                        cursor: 'pointer',
                                        background: signalFilter === type ? (type === 'BUY' ? 'var(--green)' : 'var(--red)') : 'transparent',
                                        color: signalFilter === type ? 'white' : 'var(--text-muted)',
                                        transition: 'all 0.2s ease'
                                    }}
                                >
                                    {type}
                                </button>
                            ))}
                        </div>

                        {/* Horizon Tabs */}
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
                    </div>
                </div>

                {activeSignals.length > 0 ? (
                    <div className="card" style={{
                        padding: 0,
                        overflow: 'hidden',
                        border: `1px solid ${signalFilter === 'BUY' ? 'var(--green-glow)' : 'var(--red-glow)'}`
                    }}>
                        <table className="market-table">
                            <thead>
                                <tr>
                                    <th style={{ width: '25px', padding: '0.75rem 0', textAlign: 'center' }}>#</th>
                                    <th onClick={() => requestBuySort('symbol')} style={{ cursor: 'pointer' }}>
                                        Asset {buySortConfig.key === 'symbol' ? (buySortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                                    </th>
                                    <th onClick={() => requestBuySort('price')} style={{ cursor: 'pointer' }}>
                                        Price {buySortConfig.key === 'price' ? (buySortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                                    </th>
                                    <th onClick={() => requestBuySort('change_24h')} style={{ cursor: 'pointer' }}>
                                        24h % {buySortConfig.key === 'change_24h' ? (buySortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                                    </th>
                                    <th onClick={() => requestBuySort('rsi')} style={{ cursor: 'pointer' }}>
                                        RSI <span className="tooltip-trigger" data-tooltip="Relative Strength Index: <30 is Oversold (Buy), >70 is Overbought (Sell).">ℹ️</span> {buySortConfig.key === 'rsi' ? (buySortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                                    </th>
                                    <th onClick={() => requestBuySort('trend_strength')} style={{ cursor: 'pointer' }}>
                                        Trend <span className="tooltip-trigger" data-tooltip="Distance from EMA200. Positive means long-term uptrend; negative means downtrend.">ℹ️</span> {buySortConfig.key === 'trend_strength' ? (buySortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                                    </th>
                                    <th>
                                        Horizons <span className="tooltip-trigger" data-tooltip="Dots represent outlook for: 1-4h, 1-3d, 1-2w, 1m+. Green = Bullish.">ℹ️</span>
                                    </th>
                                    <th onClick={() => requestBuySort('score')} style={{ cursor: 'pointer' }}>
                                        Score {buySortConfig.key === 'score' ? (buySortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                                    </th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {activeSignals.map((coin, i) => (
                                    <tr key={coin.symbol} style={{ background: signalFilter === 'BUY' ? 'rgba(16, 185, 129, 0.05)' : 'rgba(239, 68, 68, 0.05)' }}>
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
                                        <td style={{ fontFamily: 'var(--font-mono)', color: signalFilter === 'BUY' ? (coin.rsi < 30 ? 'var(--green)' : 'var(--text-primary)') : (coin.rsi > 70 ? 'var(--red)' : 'var(--text-primary)') }}>{coin.rsi}</td>
                                        <td style={{ fontFamily: 'var(--font-mono)', color: coin.trend_strength > 0 ? 'var(--green)' : 'var(--red)' }}>
                                            {coin.trend_strength > 0 ? '+' : ''}{coin.trend_strength}%
                                        </td>
                                        <td>
                                            <div style={{ display: 'flex', gap: '4px' }}>
                                                {coin.horizons && Object.values(coin.horizons).map((h, idx) => (
                                                    <div key={idx} title={`${h.label}: ${h.outlook}`} style={{ width: '8px', height: '8px', borderRadius: '50%', background: h.outlook === 'Bullish' ? 'var(--green)' : h.outlook === 'Bearish' ? 'var(--red)' : 'var(--text-muted)' }} />
                                                ))}
                                            </div>
                                        </td>
                                        <td>
                                            <span className={`score-badge ${signalFilter === 'BUY' ? 'high' : 'low'}`}>{coin.score}</span>
                                        </td>
                                        <td>
                                            <Link to={`/coin/${coin.symbol}`} className={`btn ${signalFilter === 'BUY' ? 'btn-success' : 'btn-danger'} btn-sm`}>
                                                {signalFilter === 'BUY' ? 'Buy Now' : 'Short Now'}
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="card" style={{ padding: '3rem', textAlign: 'center', border: '1px dashed var(--border-color)' }}>
                        <div style={{ fontSize: '2rem', marginBottom: '1rem' }}>🔭</div>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.25rem' }}>No Active {signalFilter} Signals</div>
                        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                            There are currently no coins with a {signalFilter === 'BUY' ? 'Bullish' : 'Bearish'} outlook for the <span style={{ color: 'var(--accent-primary)', fontWeight: 700 }}>{selectedHorizon}</span> timeframe.
                            <br />Try switching to another horizon or check back later!
                        </div>
                    </div>
                )}
            </div>

            {/* 📊 Full Market List Section */}
            <h2 className="section-title" style={{ fontSize: '1.2rem' }}>📊 Full Market Overview</h2>
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <table className="market-table">
                    <thead>
                        <tr>
                            <th style={{ width: '25px', padding: '0.75rem 0', textAlign: 'center' }}>#</th>
                            <th onClick={() => requestSort('symbol')} style={{ cursor: 'pointer' }}>
                                Asset {sortConfig.key === 'symbol' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                            </th>
                            <th onClick={() => requestSort('price')} style={{ cursor: 'pointer' }}>
                                Price {sortConfig.key === 'price' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                            </th>
                            <th onClick={() => requestSort('change_24h')} style={{ cursor: 'pointer' }}>
                                24h % {sortConfig.key === 'change_24h' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                            </th>
                            <th onClick={() => requestSort('rsi')} style={{ cursor: 'pointer' }}>
                                RSI <span className="tooltip-trigger" data-tooltip="Relative Strength Index: <30 is Oversold (Buy), >70 is Overbought (Sell).">ℹ️</span> {sortConfig.key === 'rsi' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                            </th>
                            <th onClick={() => requestSort('trend_strength')} style={{ cursor: 'pointer' }}>
                                Trend <span className="tooltip-trigger" data-tooltip="Distance from EMA200. Positive means long-term uptrend; negative means downtrend.">ℹ️</span> {sortConfig.key === 'trend_strength' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                            </th>
                            <th onClick={() => requestSort('volatility')} style={{ cursor: 'pointer' }}>
                                Volat. <span className="tooltip-trigger" data-tooltip="Average daily price movement %. High volatility = High Risk/Reward.">ℹ️</span> {sortConfig.key === 'volatility' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                            </th>
                            <th>
                                Horizons <span className="tooltip-trigger" data-tooltip="Dots represent outlook for: 1-4h, 1-3d, 1-2w, 1m+. Green = Bullish.">ℹ️</span>
                            </th>
                            <th onClick={() => requestSort('volume_24h')} style={{ cursor: 'pointer' }}>
                                Volume {sortConfig.key === 'volume_24h' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                            </th>
                            <th onClick={() => requestSort('score')} style={{ cursor: 'pointer' }}>
                                Score {sortConfig.key === 'score' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                            </th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredCoins.map((coin, i) => (
                            <tr key={coin.symbol}>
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
                                <td style={{ fontWeight: 600 }}>{formatPrice(coin.price)}</td>
                                <td className={coin.change_24h >= 0 ? 'positive' : 'negative'}>
                                    {coin.change_24h >= 0 ? '+' : ''}{coin.change_24h.toFixed(2)}%
                                </td>
                                <td style={{ fontFamily: 'var(--font-mono)', color: coin.rsi > 70 ? 'var(--red)' : coin.rsi < 30 ? 'var(--green)' : 'var(--text-primary)' }}>
                                    {coin.rsi.toFixed(1)}
                                </td>
                                <td style={{ fontFamily: 'var(--font-mono)', color: coin.trend_strength > 0 ? 'var(--green)' : 'var(--red)' }}>
                                    {coin.trend_strength > 0 ? '+' : ''}{coin.trend_strength.toFixed(1)}%
                                </td>
                                <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                                    {coin.volatility.toFixed(2)}%
                                </td>
                                <td>
                                    <div style={{ display: 'flex', gap: '4px' }}>
                                        {coin.horizons && Object.values(coin.horizons).map((h, idx) => (
                                            <div
                                                key={idx}
                                                title={`${h.label}: ${h.outlook}`}
                                                style={{
                                                    width: '8px',
                                                    height: '8px',
                                                    borderRadius: '50%',
                                                    background: h.outlook === 'Bullish' ? 'var(--green)' : h.outlook === 'Bearish' ? 'var(--red)' : 'var(--text-muted)'
                                                }}
                                            />
                                        ))}
                                    </div>
                                </td>
                                <td style={{ color: 'var(--text-muted)' }}>{formatVolume(coin.volume_24h)}</td>
                                <td>
                                    <span className={`score-badge ${coin.score >= 70 ? 'high' : coin.score >= 50 ? 'medium' : 'low'}`}>
                                        {coin.score}
                                    </span>
                                </td>
                                <td>
                                    <Link to={`/coin/${coin.symbol}`} className="btn btn-outline btn-sm">
                                        Analyze
                                    </Link>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
