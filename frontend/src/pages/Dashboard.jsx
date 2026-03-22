import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getCoins, getTopSignals, getMarketStatus, getWhaleFeed } from '../services/api';
import useMultiWebSocket from '../hooks/useMultiWebSocket';

/**
 * Dashboard — coin list + top signals + market regime overview.
 */
export default function Dashboard() {
    const [sortKey, setSortKey] = useState('volume_24h');
    const [sortDir, setSortDir] = useState('desc');
    const [viewMode, setViewMode] = useState('grid'); // 'grid' or 'list'

    // Fetch all coins
    const { data: coinsData, isLoading: coinsLoading, refetch: refetchCoins } = useQuery({
        queryKey: ['coins'],
        queryFn: getCoins,
        refetchInterval: 60000, // Refresh every minute
    });

    // Fetch top signals
    const { data: signalsData, isLoading: signalsLoading, refetch: refetchSignals } = useQuery({
        queryKey: ['topSignals'],
        queryFn: () => getTopSignals(5),
        refetchInterval: 30000, // Refresh every 30s
    });

    // Fetch market regime
    const { data: regime, isLoading: regimeLoading, refetch: refetchRegime } = useQuery({
        queryKey: ['marketRegime'],
        queryFn: getMarketStatus,
        refetchInterval: 300000, // Refresh every 5m
    });

    // Fetch global whale feed
    const { data: whaleFeed, isLoading: whaleLoading, refetch: refetchWhale } = useQuery({
        queryKey: ['whaleFeed'],
        queryFn: getWhaleFeed,
        refetchInterval: 30000, // Refresh every 30s
    });

    const rawCoins = coinsData?.coins || [];
    const topSignals = signalsData?.top_signals || [];
    const loading = coinsLoading || signalsLoading || regimeLoading;

    // Get symbols for live prices (top 30 by volume)
    const topSymbols = useMemo(() =>
        rawCoins.slice(0, 30).map(c => c.symbol),
        [rawCoins]);

    const livePrices = useMultiWebSocket(topSymbols);

    // Merge live prices into coins
    const coins = useMemo(() => {
        return rawCoins.map(c => ({
            ...c,
            price: livePrices[c.symbol] || c.price
        }));
    }, [rawCoins, livePrices]);

    const loadData = () => {
        refetchCoins();
        refetchSignals();
        refetchRegime();
        refetchWhale();
    };

    const sortedCoins = [...coins].sort((a, b) => {
        if (a[sortKey] < b[sortKey]) return sortDir === 'asc' ? -1 : 1;
        if (a[sortKey] > b[sortKey]) return sortDir === 'asc' ? 1 : -1;
        return 0;
    });

    const formatPrice = (p) => {
        if (p >= 1) return `$${p.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
        return `$${p.toFixed(6)}`;
    };

    const formatVolume = (v) => {
        if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
        if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
        return `$${v.toLocaleString()}`;
    };

    if (loading) {
        return (
            <div className="page">
                <div className="loading-container">
                    <div className="spinner" />
                    <div className="loading-text">Loading market data…</div>
                </div>
            </div>
        );
    }

    const isRiskOn = regime?.regime?.includes('On');

    return (
        <div className="page" style={{ maxWidth: '100%', overflowX: 'hidden', boxSizing: 'border-box' }}>
            {/* Hero section */}
            <div className="fade-in" style={{ marginBottom: '2rem' }}>
                <h1 style={{ fontSize: '1.8rem', fontWeight: 800, letterSpacing: '-0.03em', marginBottom: '0.35rem' }}>
                    Crypto Intelligence
                </h1>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    Real-time signals, analysis, and trade planning
                </p>
            </div>

            {/* Market regime + stats row */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '1rem',
                marginBottom: '2rem',
                maxWidth: '100%',
                boxSizing: 'border-box'
            }} className="fade-in fade-in-delay-1">
                {/* Market Regime */}
                <div className="card">
                    <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        Market Regime
                        <span className="tooltip-trigger" data-tooltip="The 'Traffic Light' for the entire market. 🟢 Risk-On: BTC is in an uptrend; safe to buy. 🔴 Risk-Off: BTC is in a downtrend; be very cautious even with buy signals.">ℹ️</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '0.5rem' }}>
                        <span style={{ fontSize: '2rem' }}>{isRiskOn ? '🟢' : '🔴'}</span>
                        <div>
                            <div style={{ fontSize: '1.2rem', fontWeight: 700, color: isRiskOn ? 'var(--green)' : 'var(--red)' }}>{regime?.regime || 'Loading…'}</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>BTC 4H vs EMA200</div>
                        </div>
                    </div>
                </div>

                {/* BTC Price */}
                <div className="card">
                    <div className="card-title">Bitcoin</div>
                    <div className="card-value" style={{ marginTop: '0.5rem' }}>
                        ${regime?.btc_price?.toLocaleString() || '—'}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                        EMA200: ${regime?.btc_ema200?.toLocaleString() || '—'}
                    </div>
                </div>

                {/* BTC RSI */}
                <div className="card">
                    <div className="card-title">BTC RSI (4H)</div>
                    <div className="card-value" style={{
                        marginTop: '0.5rem',
                        color: regime?.btc_rsi > 70 ? 'var(--red)' : regime?.btc_rsi < 30 ? 'var(--green)' : 'var(--text-primary)'
                    }}>
                        {regime?.btc_rsi?.toFixed(1) || '—'}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                        {regime?.btc_rsi > 70 ? 'Overbought' : regime?.btc_rsi < 30 ? 'Oversold' : 'Normal range'}
                    </div>
                </div>

                {/* Signal count (Buy) */}
                <div className="card">
                    <div className="card-title">Active Signals (Buy)</div>
                    <div className="card-value" style={{ marginTop: '0.5rem', color: 'var(--green)' }}>
                        {coins.filter(c => c.signal_type === 'BUY').length}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                        Buy signals across tracked coins
                    </div>
                </div>

                {/* Signal count (Sell) */}
                <div className="card">
                    <div className="card-title">Short Signals (Sell)</div>
                    <div className="card-value" style={{ marginTop: '0.5rem', color: 'var(--red)' }}>
                        {coins.filter(c => c.signal_type === 'SELL').length}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                        Sell signals across tracked coins
                    </div>
                </div>
            </div>

            {/* 🐋 Global Whale Ticker */}
            <div className="fade-in fade-in-delay-1" style={{ marginBottom: '2rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        🐋 LIVE WHALE FEED
                    </div>
                    <div style={{ height: '1px', flex: 1, background: 'linear-gradient(90deg, var(--border-color), transparent)' }} />
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span className="pulse-dot" />
                        <span style={{ fontSize: '0.65rem', color: 'var(--green)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Real-time</span>
                    </div>
                </div>

                <div className="whale-ticker-container" style={{
                    display: 'flex',
                    gap: '1rem',
                    overflowX: 'auto',
                    paddingBottom: '0.5rem',
                    scrollbarWidth: 'none',
                    msOverflowStyle: 'none',
                    maxWidth: '100%'
                }}>
                    {whaleFeed?.feed?.length > 0 ? whaleFeed.feed.map((t, i) => (
                        <Link
                            key={i}
                            to={`/coin/${t.symbol}USDT`}
                            className="whale-pill"
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.6rem',
                                padding: '0.4rem 0.8rem',
                                background: 'rgba(255, 255, 255, 0.03)',
                                border: '1px solid var(--border-color)',
                                borderRadius: '100px',
                                whiteSpace: 'nowrap',
                                textDecoration: 'none',
                                transition: 'all 0.2s ease',
                                flexShrink: 0
                            }}
                        >
                            <img
                                src={`https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/${t.symbol.toLowerCase()}.png`}
                                alt=""
                                style={{ width: '16px', height: '16px' }}
                                onError={(e) => { e.target.src = 'https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/generic.png'; }}
                            />
                            <span style={{ fontWeight: 800, fontSize: '0.8rem', color: 'var(--text-primary)' }}>{t.symbol}</span>
                            <span style={{
                                fontSize: '0.7rem',
                                fontWeight: 800,
                                color: t.side === 'BUY' ? 'var(--green)' : 'var(--red)',
                                background: t.side === 'BUY' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                                padding: '0.1rem 0.4rem',
                                borderRadius: '4px'
                            }}>
                                {t.side}
                            </span>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                                ${t.amount_usd.toLocaleString()}
                            </span>
                        </Link>
                    )) : (
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', padding: '0.5rem' }}>Waiting for whale activity...</div>
                    )}
                </div>
            </div>

            {/* Main Content Area (Full Width) */}
            <div className="fade-in fade-in-delay-2">
                {/* Top signals */}
                {topSignals.length > 0 && (
                    <div style={{ marginBottom: '2.5rem' }}>
                        <div className="section-header">
                            <div>
                                <h2 className="section-title">🔥 Top Intelligence Signals</h2>
                                <div className="section-subtitle">Highest-scoring coins across all timeframes</div>
                            </div>
                            <div style={{ display: 'flex', gap: '1rem' }}>
                                <button className="btn btn-outline btn-sm" onClick={loadData}>
                                    ↻ Refresh
                                </button>
                                <Link to="/market" className="btn btn-primary btn-sm">
                                    Market Explorer 🌐
                                </Link>
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.25rem' }}>
                            {topSignals.map((sig, i) => (
                                <Link
                                    key={sig.symbol}
                                    to={`/coin/${sig.symbol}`}
                                    className={`coin-card fade-in ${sig.scan_type === 'QUICK' ? 'quick-scan' : 'deep-scan'}`}
                                    style={{ animationDelay: `${i * 0.1}s` }}
                                >
                                    <div className="coin-card-top">
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                            <img
                                                src={`https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/${sig.symbol.replace('USDT', '').toLowerCase()}.png`}
                                                alt=""
                                                style={{ width: '24px', height: '24px' }}
                                                onError={(e) => { e.target.src = 'https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/generic.png'; }}
                                            />
                                            <span className="coin-symbol" style={{ fontSize: '1.1rem' }}>{sig.symbol.replace('USDT', '')}</span>
                                            <div style={{ display: 'flex', gap: '3px' }}>
                                                {sig.horizons && Object.values(sig.horizons).map((h, idx) => (
                                                    <div
                                                        key={idx}
                                                        title={`${h.label}: ${h.outlook}`}
                                                        style={{
                                                            width: '6px',
                                                            height: '6px',
                                                            borderRadius: '50%',
                                                            background: h.outlook === 'Bullish' ? 'var(--green)' : h.outlook === 'Bearish' ? 'var(--red)' : 'var(--text-muted)'
                                                        }}
                                                    />
                                                ))}
                                            </div>
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                                            <span className={`signal-badge ${sig.signal_type.toLowerCase()}`}>
                                                {sig.signal_type}
                                            </span>
                                            <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                                {sig.scan_type === 'QUICK' ? '⚡ Quick' : '🧠 Deep'}
                                            </span>
                                        </div>
                                    </div>

                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
                                        <span className={`score-badge ${sig.score >= 70 ? 'high' : sig.score >= 50 ? 'medium' : 'low'}`} style={{ fontSize: '0.85rem', padding: '0.2rem 0.6rem' }}>
                                            Score: {sig.score}
                                        </span>
                                        <div style={{ display: 'flex', gap: '6px' }}>
                                            {sig.large_trades?.length > 0 && (
                                                <span title="Whale Activity Detected" style={{ fontSize: '0.9rem' }}>🐋</span>
                                            )}
                                            {sig.latest_news?.some(n => n.sentiment === 'Bullish') && (
                                                <span title="Bullish News Detected" style={{ fontSize: '0.9rem' }}>📰</span>
                                            )}
                                        </div>
                                    </div>

                                    <div style={{ marginTop: '0.75rem', fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                                        {sig.reason}
                                    </div>
                                </Link>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* All coins */}
            <div className="fade-in fade-in-delay-3">
                <div className="section-header">
                    <div>
                        <h2 className="section-title">📊 Market Overview</h2>
                        <div className="section-subtitle">Top 30 active coins — click for full analysis</div>
                    </div>
                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                        <div style={{ display: 'flex', background: 'var(--bg-tertiary)', padding: '3px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                            <button
                                className={`btn btn-sm ${viewMode === 'grid' ? 'btn-primary' : ''}`}
                                style={{ padding: '0.3rem 0.6rem', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: '36px' }}
                                onClick={() => setViewMode('grid')}
                                title="Grid View"
                            >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <rect x="3" y="3" width="7" height="7"></rect>
                                    <rect x="14" y="3" width="7" height="7"></rect>
                                    <rect x="14" y="14" width="7" height="7"></rect>
                                    <rect x="3" y="14" width="7" height="7"></rect>
                                </svg>
                            </button>
                            <button
                                className={`btn btn-sm ${viewMode === 'list' ? 'btn-primary' : ''}`}
                                style={{ padding: '0.3rem 0.6rem', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: '36px' }}
                                onClick={() => setViewMode('list')}
                                title="List View"
                            >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <line x1="8" y1="6" x2="21" y2="6"></line>
                                    <line x1="8" y1="12" x2="21" y2="12"></line>
                                    <line x1="8" y1="18" x2="21" y2="18"></line>
                                    <line x1="3" y1="6" x2="3.01" y2="6"></line>
                                    <line x1="3" y1="12" x2="3.01" y2="12"></line>
                                    <line x1="3" y1="18" x2="3.01" y2="18"></line>
                                </svg>
                            </button>
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Sort:</span>
                            <select
                                className="form-select"
                                style={{ width: 'auto', padding: '0.2rem 0.5rem', fontSize: '0.75rem' }}
                                value={sortKey}
                                onChange={(e) => setSortKey(e.target.value)}
                            >
                                <option value="volume_24h">Volume</option>
                                <option value="change_24h">Change</option>
                                <option value="price">Price</option>
                                <option value="score">Score</option>
                            </select>
                            <button
                                className="btn btn-outline btn-sm"
                                style={{ padding: '0.2rem 0.5rem' }}
                                onClick={() => setSortDir(sortDir === 'asc' ? 'desc' : 'asc')}
                            >
                                {sortDir === 'asc' ? '↑' : '↓'}
                            </button>
                        </div>
                        <Link to="/market" className="btn btn-primary btn-sm">
                            View All 🌐
                        </Link>
                    </div>
                </div>

                {viewMode === 'grid' ? (
                    <div className="coin-grid" style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                        gap: '1rem',
                        width: '100%',
                        boxSizing: 'border-box'
                    }}>
                        {sortedCoins.slice(0, 30).map((coin, i) => (
                            <Link
                                key={coin.symbol}
                                to={`/coin/${coin.symbol}`}
                                className="coin-card fade-in"
                                style={{ animationDelay: `${i * 0.05}s`, position: 'relative' }}
                            >
                                {/* Rank Number */}
                                <div style={{ position: 'absolute', top: '4px', left: '6px', fontSize: '0.6rem', color: 'var(--text-muted)', fontWeight: 700, opacity: 0.5 }}>
                                    #{i + 1}
                                </div>
                                <div className="coin-card-top" style={{ marginTop: '0.2rem' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                        <img
                                            src={`https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/${coin.symbol.replace('USDT', '').toLowerCase()}.png`}
                                            alt=""
                                            style={{ width: '18px', height: '18px' }}
                                            onError={(e) => { e.target.src = 'https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/generic.png'; }}
                                        />
                                        <span className="coin-symbol">{coin.symbol.replace('USDT', '')}</span>
                                        <div style={{ display: 'flex', gap: '2px' }}>
                                            {coin.horizons && Object.values(coin.horizons).map((h, idx) => (
                                                <div
                                                    key={idx}
                                                    title={`${h.label}: ${h.outlook}`}
                                                    style={{
                                                        width: '5px',
                                                        height: '5px',
                                                        borderRadius: '50%',
                                                        background: h.outlook === 'Bullish' ? 'var(--green)' : h.outlook === 'Bearish' ? 'var(--red)' : 'var(--text-muted)'
                                                    }}
                                                />
                                            ))}
                                        </div>
                                        {/* Whale & News Indicators */}
                                        <div style={{ display: 'flex', gap: '3px', marginLeft: '2px' }}>
                                            {coin.large_trades?.length > 0 && (
                                                <span title="Whale Activity Detected" style={{ fontSize: '0.7rem' }}>🐋</span>
                                            )}
                                            {coin.latest_news?.some(n => n.sentiment === 'Bullish') && (
                                                <span title="Bullish News Detected" style={{ fontSize: '0.7rem' }}>📰</span>
                                            )}
                                        </div>
                                    </div>
                                    <span className={`coin-change ${coin.change_24h >= 0 ? 'positive' : 'negative'}`}>
                                        {coin.change_24h >= 0 ? '+' : ''}{coin.change_24h?.toFixed(2)}%
                                    </span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                                    <div className="coin-price">{formatPrice(coin.price)}</div>
                                    <div className={`signal-badge ${coin.signal_type?.toLowerCase()}`} style={{ fontSize: '0.65rem', padding: '0.1rem 0.4rem' }}>
                                        {coin.signal_type}
                                    </div>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
                                    <div className="coin-volume">Vol: {formatVolume(coin.volume_24h)}</div>
                                    <span className={`score-badge ${coin.score >= 70 ? 'high' : coin.score >= 50 ? 'medium' : 'low'}`} style={{ fontSize: '0.7rem' }}>
                                        {coin.score}
                                    </span>
                                </div>
                            </Link>
                        ))}
                    </div>
                ) : (
                    <div className="card" style={{ padding: 0, overflowX: 'auto', boxSizing: 'border-box' }}>
                        <table className="market-table" style={{ minWidth: '600px' }}>
                            <thead>
                                <tr>
                                    <th style={{ width: '25px', padding: '0.75rem 0', textAlign: 'center' }}>#</th>
                                    <th>Asset</th>
                                    <th>Price</th>
                                    <th>24h %</th>
                                    <th>Horizons</th>
                                    <th>Score</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sortedCoins.slice(0, 30).map((coin, i) => (
                                    <tr key={coin.symbol}>
                                        <td style={{ textAlign: 'center', padding: '0.75rem 0', fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700 }}>{i + 1}</td>
                                        <td>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                <img
                                                    src={`https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/${coin.symbol.replace('USDT', '').toLowerCase()}.png`}
                                                    alt=""
                                                    style={{ width: '18px', height: '18px' }}
                                                    onError={(e) => { e.target.src = 'https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/generic.png'; }}
                                                />
                                                <div style={{ fontWeight: 700 }}>{coin.symbol.replace('USDT', '')}</div>
                                            </div>
                                        </td>
                                        <td style={{ fontFamily: 'var(--font-mono)' }}>{formatPrice(coin.price)}</td>
                                        <td className={coin.change_24h >= 0 ? 'positive' : 'negative'}>
                                            {coin.change_24h >= 0 ? '+' : ''}{coin.change_24h?.toFixed(2)}%
                                        </td>
                                        <td>
                                            <div style={{ display: 'flex', gap: '4px' }}>
                                                {coin.horizons && Object.values(coin.horizons).map((h, idx) => (
                                                    <div key={idx} title={`${h.label}: ${h.outlook}`} style={{ width: '8px', height: '8px', borderRadius: '50%', background: h.outlook === 'Bullish' ? 'var(--green)' : h.outlook === 'Bearish' ? 'var(--red)' : 'var(--text-muted)' }} />
                                                ))}
                                            </div>
                                        </td>
                                        <td>
                                            <span className={`score-badge ${coin.score >= 70 ? 'high' : coin.score >= 50 ? 'medium' : 'low'}`}>
                                                {coin.score}
                                            </span>
                                        </td>
                                        <td>
                                            <Link to={`/coin/${coin.symbol}`} className="btn btn-outline btn-sm" style={{ padding: '0.1rem 0.5rem', fontSize: '0.7rem' }}>
                                                Analyze
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
