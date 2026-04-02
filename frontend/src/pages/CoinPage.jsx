import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getSignal, saveTrade, getNotes } from '../services/api';
import useWebSocket from '../hooks/useWebSocket';
import ScoreGauge from '../components/ScoreGauge';
import ScoreBreakdown from '../components/ScoreBreakdown';
import PriceChart from '../components/PriceChart';
import TradeBox from '../components/TradeBox';
import NotesPanel from '../components/NotesPanel';
import SentimentPanel from '../components/SentimentPanel';

const LivePrice = React.memo(({ symbol, initialPrice }) => {
    const { price: livePrice } = useWebSocket(symbol);
    const displayPrice = livePrice || initialPrice || 0;
    return (
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '1.8rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            ${displayPrice?.toLocaleString(undefined, { maximumFractionDigits: 6 })}
            {livePrice !== null && <span className="live-dot" style={{ marginLeft: '0.75rem', verticalAlign: 'middle' }} title="Live price" />}
        </span>
    );
});

/**
 * Full coin analysis page — signal, chart, trade plan, futures, explanation, notes.
 */
export default function CoinPage() {
    const { symbol } = useParams();
    const queryClient = useQueryClient();
    const horizonMap = {
        '1-4h': 'intraday',
        '1-3d': 'short_term',
        '1-2w': 'mid_term',
        '1m+': 'long_term'
    };

    const reverseHorizonMap = {
        'intraday': '1-4h',
        'short_term': '1-3d',
        'mid_term': '1-2w',
        'long_term': '1m+'
    };

    const [selectedHorizon, setSelectedHorizon] = useState(() => {
        const saved = localStorage.getItem('market_horizon');
        return horizonMap[saved] || 'intraday';
    });
    const [savedHorizons, setSavedHorizons] = useState({}); // { horizonKey: true }


    // Fetch signal analysis
    const { data: analysis, isLoading: analysisLoading, error: analysisError, refetch: loadAnalysis } = useQuery({
        queryKey: ['signal', symbol],
        queryFn: () => getSignal(symbol),
        refetchInterval: 30000, // Refresh every 30s
    });

    // Fetch notes
    const { data: notesData, refetch: loadNotes } = useQuery({
        queryKey: ['notes', symbol],
        queryFn: () => getNotes(symbol),
    });

    const notes = notesData?.notes || [];
    const loading = analysisLoading;
    const error = analysisError?.message;

    const { mutate: saveTradeMutation, isLoading: saving } = useMutation({
        mutationFn: saveTrade,
        onSuccess: (data, variables) => {
            // Mark this specific horizon as saved
            setSavedHorizons(prev => ({ ...prev, [selectedHorizon]: true }));

            // Clear the "Saved" state after 3 seconds
            setTimeout(() => {
                setSavedHorizons(prev => ({ ...prev, [selectedHorizon]: false }));
            }, 3000);

            // Invalidate trades query to refresh the list if needed
            queryClient.invalidateQueries(['trades']);
        },
        onError: (err) => {
            alert(`Failed: ${err.message}`);
        }
    });

    const initialSelectionMade = React.useRef(false);

    // Reset ref when symbol changes
    React.useEffect(() => {
        initialSelectionMade.current = false;
    }, [symbol]);

    // Auto-select the best horizon (one with an active signal) only once per symbol
    React.useEffect(() => {
        if (analysis?.horizons && !initialSelectionMade.current) {
            // Find first horizon with a trade plan
            const best = Object.entries(analysis.horizons).find(([_, h]) => h.trade_plan);
            if (best) {
                setSelectedHorizon(best[0]);
                initialSelectionMade.current = true;
            }
        }
    }, [analysis, symbol]);

    const handleSaveTrade = (horizonKey) => {
        const targetKey = horizonKey || selectedHorizon;
        const tp = analysis?.horizons?.[targetKey]?.trade_plan;
        if (!tp) return;

        saveTradeMutation({
            symbol: symbol,
            side: tp.side,
            entry_price: tp.entry,
            stop_loss: tp.stop_loss,
            target: tp.target,
            rr_ratio: tp.rr_ratio,
            position_size: tp.position_size, // Now a string, backend updated to handle it
            score: analysis.horizons[targetKey].score,
            notes: `Horizon: ${tp.horizon}. Score: ${analysis.horizons[targetKey].score}`,
        });
    };

    const planRefs = {
        intraday: React.useRef(null),
        short_term: React.useRef(null),
        mid_term: React.useRef(null),
        long_term: React.useRef(null),
    };

    const scrollToPlan = (key) => {
        setSelectedHorizon(key);
        localStorage.setItem('market_horizon', reverseHorizonMap[key]);
        planRefs[key]?.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    if (loading) {
        return (
            <div className="page">
                <div className="loading-container">
                    <div className="spinner" />
                    <div className="loading-text">Analyzing {symbol}…</div>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="page">
                <div className="empty-state">
                    <div className="empty-state-icon">❌</div>
                    <div>Error: {error}</div>
                    <button className="btn btn-primary" style={{ marginTop: '1rem' }} onClick={loadAnalysis}>
                        Retry
                    </button>
                </div>
            </div>
        );
    }

    const a = analysis?.symbol === symbol ? analysis : null;
    const ind = a?.indicators || {};

    return (
        <div className="page" key={symbol}>
            {/* Header */}
            <div className="coin-page-header">
                <img
                    src={`https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/${symbol?.replace('USDT', '').toLowerCase()}.png`}
                    alt=""
                    style={{ width: '64px', height: '64px', borderRadius: '50%' }}
                    className="animate-float"
                    onError={(e) => { e.target.src = 'https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/generic.png'; }}
                />
                <div style={{ flex: 1 }}>
                    <h1 className="text-gradient" style={{ fontSize: '3.5rem', fontWeight: 900, letterSpacing: '-0.05em', margin: 0 }}>
                        {symbol?.replace('USDT', '')}
                    </h1>
                    <div className="coin-page-meta" style={{ gap: '1.5rem', marginTop: '0.5rem' }}>
                        <LivePrice symbol={symbol} initialPrice={ind.price} />
                        <span className={`signal-badge ${a?.signal_type?.toLowerCase()} neon-glow-${a?.signal_type === 'BUY' ? 'green' : 'red'}`} style={{ fontSize: '1.1rem', padding: '0.5rem 1.5rem' }}>
                            {a?.score >= 95 ? '🌟 GOD-TIER' : a?.score >= 90 ? '💎 ELITE' : a?.signal_type}
                        </span>
                        <span className={`score-badge ${a?.score >= 70 ? 'high' : a?.score >= 50 ? 'medium' : 'low'}`} style={{ fontSize: '1.1rem', padding: '0.5rem 1.2rem' }}>
                            Score: {a?.score}
                        </span>
                        <span style={{
                            padding: '0.25rem 0.75rem',
                            borderRadius: 'var(--radius-sm)',
                            fontSize: '0.75rem',
                            fontWeight: 800,
                            background: a?.risk_level === 'Low' ? 'var(--green-soft)' : a?.risk_level === 'Extreme' ? 'var(--red-soft)' : 'var(--bg-tertiary)',
                            color: a?.risk_level === 'Low' ? 'var(--green)' : a?.risk_level === 'Extreme' ? 'var(--red)' : 'var(--text-muted)',
                            border: `1px solid ${a?.risk_level === 'Low' ? 'var(--green)' : a?.risk_level === 'Extreme' ? 'var(--red)' : 'var(--border-color)'}`
                        }}>
                            Risk: {a?.risk_level}
                        </span>
                    </div>
                </div>
                <button className="btn btn-outline btn-sm" style={{ marginLeft: 'auto' }} onClick={loadAnalysis}>
                    ↻ Refresh
                </button>
            </div>

            {/* Multi-Horizon Predictions */}
            {a?.horizons && (
                <div className="card" style={{ marginBottom: '1.5rem', padding: '1rem' }}>
                    <div className="card-title" style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        🎯 Prediction Horizons
                        <span className="tooltip-trigger" data-tooltip="AI-driven outlook for different investment timeframes.">ℹ️</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                        {Object.entries(a.horizons).map(([key, h]) => (
                            <div
                                key={key}
                                onClick={() => scrollToPlan(key)}
                                style={{
                                    position: 'relative',
                                    background: selectedHorizon === key ? 'rgba(99, 102, 241, 0.15)' : 'rgba(255, 255, 255, 0.02)',
                                    padding: '0.75rem',
                                    borderRadius: 'var(--radius-md)',
                                    border: selectedHorizon === key ? '1px solid var(--accent-primary)' : '1px solid var(--border-color)',
                                    textAlign: 'center',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s ease',
                                    transform: selectedHorizon === key ? 'scale(1.02)' : 'scale(1)',
                                    boxShadow: selectedHorizon === key ? '0 0 15px rgba(99, 102, 241, 0.2)' : 'none'
                                }}
                            >
                                {h.trade_plan && (
                                    <div style={{
                                        position: 'absolute',
                                        top: '-8px',
                                        right: '-8px',
                                        background: h.trade_plan.side === 'BUY' ? 'var(--green)' : 'var(--red)',
                                        color: 'white',
                                        fontSize: '0.6rem',
                                        fontWeight: 900,
                                        padding: '2px 6px',
                                        borderRadius: '4px',
                                        boxShadow: '0 2px 10px rgba(0,0,0,0.3)',
                                        zIndex: 10
                                    }}>
                                        {h.trade_plan.side}
                                    </div>
                                )}
                                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.25rem' }}>
                                    {h.label}
                                </div>
                                <div style={{
                                    fontSize: '1.1rem',
                                    fontWeight: 800,
                                    color: h.outlook === 'Bullish' ? 'var(--green)' : h.outlook === 'Bearish' ? 'var(--red)' : 'var(--text-secondary)',
                                    marginBottom: '0.25rem'
                                }}>
                                    {h.outlook}
                                </div>
                                <div style={{ fontSize: '0.75rem', fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                                    Score: {h.score}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Main grid */}
            <div className="analysis-grid">
                {/* Left — main content */}
                <div className="analysis-main">
                    {/* Alerts */}
                    {a?.alerts?.length > 0 && (
                        <div className="alerts-container">
                            {a.alerts.map((alert, i) => (
                                <div key={i} className={`alert-item ${alert.includes('🟢') || alert.includes('🚀') || alert.includes('🔔') ? 'bullish' :
                                    alert.includes('🔴') || alert.includes('⚠️') ? 'bearish' : 'info'
                                    }`}>
                                    {alert}
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Chart */}
                    <div>
                        <PriceChart chartData={a?.chart_data} indicators={ind} />
                    </div>

                    {/* RSI sub-chart */}
                    <div className="card">
                        <div className="card-title" style={{ marginBottom: '0.75rem' }}>RSI Indicator</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                            <div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>1H RSI</div>
                                <div style={{
                                    fontSize: '2rem',
                                    fontWeight: 800,
                                    fontFamily: 'var(--font-mono)',
                                    color: ind.rsi > 70 ? 'var(--red)' : ind.rsi < 30 ? 'var(--green)' : 'var(--text-primary)',
                                }}>
                                    {ind.rsi?.toFixed(1)}
                                </div>
                            </div>
                            <div style={{ flex: 1 }}>
                                <div style={{ position: 'relative', height: 12, background: 'var(--bg-tertiary)', borderRadius: 6, overflow: 'hidden' }}>
                                    <div style={{
                                        position: 'absolute',
                                        left: '30%', right: '30%',
                                        top: 0, bottom: 0,
                                        background: 'rgba(16, 185, 129, 0.15)',
                                        borderRadius: 0,
                                    }} />
                                    <div style={{
                                        position: 'absolute',
                                        left: `${ind.rsi || 0}%`,
                                        top: -2,
                                        width: 16, height: 16,
                                        borderRadius: '50%',
                                        background: ind.rsi > 70 ? 'var(--red)' : ind.rsi < 30 ? 'var(--green)' : 'var(--accent-primary)',
                                        border: '2px solid var(--bg-secondary)',
                                        transform: 'translateX(-50%)',
                                        transition: 'left 0.5s ease',
                                    }} />
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: 4 }}>
                                    <span>0 (Oversold)</span>
                                    <span>30</span>
                                    <span>50</span>
                                    <span>70</span>
                                    <span>100 (Overbought)</span>
                                </div>
                            </div>
                            <div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>4H RSI</div>
                                <div style={{ fontSize: '1.2rem', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                                    {ind.rsi_4h?.toFixed(1)}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Indicators grid */}
                    <div className="card">
                        <div className="card-title" style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            Technical Indicators
                            <span className="tooltip-trigger" data-tooltip="Core technical metrics used for signal scoring.">ℹ️</span>
                        </div>
                        <div className="indicator-grid">
                            <div className="indicator-item">
                                <div className="indicator-label">
                                    EMA 20 (1H)
                                    <span className="tooltip-trigger" data-tooltip="Short-term momentum indicator.">ℹ️</span>
                                </div>
                                <div className="indicator-value" style={{ color: 'var(--accent-primary)' }}>
                                    ${ind.ema20?.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                                </div>
                            </div>
                            <div className="indicator-item">
                                <div className="indicator-label">
                                    EMA 200 (1H)
                                    <span className="tooltip-trigger" data-tooltip="Long-term trend direction.">ℹ️</span>
                                </div>
                                <div className="indicator-value" style={{ color: 'var(--yellow)' }}>
                                    ${ind.ema200?.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                                </div>
                            </div>
                            <div className="indicator-item">
                                <div className="indicator-label">
                                    ATR (14)
                                    <span className="tooltip-trigger" data-tooltip="Average True Range - measures market volatility.">ℹ️</span>
                                </div>
                                <div className="indicator-value">{ind.atr?.toFixed(4)}</div>
                            </div>
                            <div className="indicator-item">
                                <div className="indicator-label">
                                    Vol Ratio
                                    <span className="tooltip-trigger" data-tooltip="Current volume vs 20-bar average volume.">ℹ️</span>
                                </div>
                                <div className="indicator-value" style={{ color: ind.vol_ratio > 1.5 ? 'var(--green)' : 'var(--text-primary)' }}>
                                    {ind.vol_ratio?.toFixed(2)}x
                                </div>
                            </div>
                            <div className="indicator-item">
                                <div className="indicator-label">
                                    Vol Spike
                                    <span className="tooltip-trigger" data-tooltip="Significant volume increase detected.">ℹ️</span>
                                </div>
                                <div className="indicator-value" style={{ color: ind.vol_spike ? 'var(--green)' : 'var(--text-muted)' }}>
                                    {ind.vol_spike ? '🔥 Yes' : 'No'}
                                </div>
                            </div>
                            <div className="indicator-item">
                                <div className="indicator-label">
                                    EMA 20 (4H)
                                    <span className="tooltip-trigger" data-tooltip="Higher timeframe momentum.">ℹ️</span>
                                </div>
                                <div className="indicator-value">${ind.ema20_4h?.toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
                            </div>
                            <div className="indicator-item">
                                <div className="indicator-label">
                                    EMA 200 (4H)
                                    <span className="tooltip-trigger" data-tooltip="Higher timeframe trend direction.">ℹ️</span>
                                </div>
                                <div className="indicator-value">${ind.ema200_4h?.toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
                            </div>
                            <div className="indicator-item">
                                <div className="indicator-label">
                                    Trend
                                    <span className="tooltip-trigger" data-tooltip="Overall trend bias based on price vs EMA200.">ℹ️</span>
                                </div>
                                <div className="indicator-value" style={{ color: ind.price > ind.ema200 ? 'var(--green)' : 'var(--red)' }}>
                                    {ind.price > ind.ema200 ? '↑ Bullish' : '↓ Bearish'}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Explanation panel */}
                    <div className="card-delay-4">
                        <div className="card-title" style={{ marginBottom: '1rem' }}>🧠 Signal Intelligence</div>

                        {/* 💡 Plain English Summary */}
                        <div style={{
                            padding: '1rem',
                            background: 'rgba(99, 102, 241, 0.1)',
                            border: '1px solid var(--accent-primary)',
                            borderRadius: 'var(--radius-md)',
                            marginBottom: '1.5rem',
                            fontSize: '0.95rem',
                            fontWeight: 700,
                            lineHeight: 1.5,
                            color: 'var(--text-primary)'
                        }}>
                            💡 THE BOTTOM LINE: <span style={{ color: 'var(--accent-hover)' }}>{a?.summary}</span>
                        </div>

                        {/* 🚀 What to do next */}
                        <div style={{ marginBottom: '1.5rem' }}>
                            <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.75rem' }}>
                                🚀 WHAT TO DO NEXT
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                                    <div style={{ width: '20px', height: '20px', borderRadius: '50%', background: 'var(--accent-primary)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', fontWeight: 900, flexShrink: 0 }}>1</div>
                                    <div style={{ fontSize: '0.85rem' }}>Check the **Market Regime** (top right). If it's 🟢 Risk-On, it's safer to trade.</div>
                                </div>
                                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                                    <div style={{ width: '20px', height: '20px', borderRadius: '50%', background: 'var(--accent-primary)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', fontWeight: 900, flexShrink: 0 }}>2</div>
                                    <div style={{ fontSize: '0.85rem' }}>Look at the **Active Trade Plan** (right side). Use the Entry, Stop Loss, and Target prices.</div>
                                </div>
                                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                                    <div style={{ width: '20px', height: '20px', borderRadius: '50%', background: 'var(--accent-primary)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', fontWeight: 900, flexShrink: 0 }}>3</div>
                                    <div style={{ fontSize: '0.85rem' }}>Only use the **Position Size** recommended (e.g., 1-3%) to protect your money.</div>
                                </div>
                            </div>
                        </div>

                        <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.75rem' }}>
                            📊 TECHNICAL DETAILS
                        </div>
                        <div className="explanation-panel">
                            {a?.explanation?.filter(line => !line.includes('THE BOTTOM LINE')).map((line, i) => (
                                <div key={i} className="explanation-item" style={{
                                    fontFamily: line.startsWith('  ') ? 'var(--font-mono)' : 'inherit',
                                    fontSize: '0.85rem',
                                    paddingLeft: line.startsWith('  ') ? '1rem' : 0,
                                }}>
                                    {line}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Futures panel */}
                    {a?.futures_data && (
                        <div className="card">
                            <div className="card-title" style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                📡 Futures Data
                                <span className="tooltip-trigger" data-tooltip="Market bias based on open interest and funding rates.">ℹ️</span>
                            </div>
                            <div className="futures-grid">
                                <div className="indicator-item">
                                    <div className="indicator-label">
                                        Open Interest
                                        <span className="tooltip-trigger" data-tooltip="Total number of outstanding derivative contracts. Shows new money entering market.">ℹ️</span>
                                    </div>
                                    <div className="indicator-value">
                                        {a.futures_data.open_interest
                                            ? Number(a.futures_data.open_interest).toLocaleString()
                                            : 'N/A'
                                        }
                                    </div>
                                </div>
                                <div className="indicator-item">
                                    <div className="indicator-label">
                                        Funding Rate
                                        <span className="tooltip-trigger" data-tooltip="Periodic payments to long or short traders. Shows market pressure.">ℹ️</span>
                                    </div>
                                    <div className="indicator-value" style={{
                                        color: Math.abs(a.futures_data.funding_rate || 0) > 0.01 ? 'var(--yellow)' : 'var(--text-primary)'
                                    }}>
                                        {a.futures_data.funding_rate
                                            ? `${(a.futures_data.funding_rate * 100).toFixed(4)}%`
                                            : 'N/A'
                                        }
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Sentiment Panel */}
                    <SentimentPanel sentimentData={a?.sentiment_data} symbol={symbol} />

                    {/* Notes */}
                    <div>
                        <NotesPanel
                            symbol={symbol}
                            notes={notes.filter(n => n.symbol === symbol)}
                            onNoteSaved={loadNotes}
                        />
                    </div>
                </div>

                {/* Right sidebar */}
                <div className="analysis-sidebar">
                    {/* Score gauge */}
                    <div className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                        <div className="card-title" style={{ width: '100%', marginBottom: '1rem' }}>Signal Score</div>
                        <ScoreGauge score={a?.score || 0} size={160} />
                        <div style={{ marginTop: '0.5rem', textAlign: 'center' }}>
                            <span className={`signal-badge ${a?.signal_type?.toLowerCase()}`} style={{ fontSize: '0.85rem' }}>
                                {a?.signal_type === 'BUY' ? '🟢 ' : a?.signal_type === 'SELL' ? '🔴 ' : '⚪ '}
                                {a?.signal_type}
                            </span>
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.5rem', textAlign: 'center' }}>
                            {a?.score >= 70 ? 'Signal active — trade plan ready' : 'Below threshold (70)'}
                        </div>
                    </div>

                    {/* Score breakdown */}
                    <div className="card">
                        <div className="card-title" style={{ marginBottom: '1rem' }}>Score Breakdown</div>
                        <ScoreBreakdown details={a?.details} />
                    </div>

                    {/* Trade Plans Section */}
                    <div>
                        <div className="card-title" style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            📋 Active Trade Plans
                            <span className="tooltip-trigger" data-tooltip="AI-generated entry, stop, and target prices for different time horizons.">ℹ️</span>
                        </div>

                        {Object.entries(a?.horizons || {}).filter(([_, h]) => h.trade_plan).length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                {Object.entries(a.horizons).filter(([_, h]) => h.trade_plan).map(([key, h]) => (
                                    <div
                                        key={key}
                                        ref={planRefs[key]}
                                        className={`card ${selectedHorizon === key ? 'active-plan' : ''}`}
                                        style={{
                                            padding: '1rem',
                                            border: selectedHorizon === key ? `1px solid ${h.trade_plan.side === 'BUY' ? 'var(--green)' : 'var(--red)'}` : '1px solid var(--border-color)',
                                            background: selectedHorizon === key ? (h.trade_plan.side === 'BUY' ? 'rgba(16, 185, 129, 0.05)' : 'rgba(239, 68, 68, 0.05)') : 'var(--bg-secondary)',
                                            boxShadow: selectedHorizon === key ? `0 0 20px ${h.trade_plan.side === 'BUY' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)'}` : 'none',
                                            cursor: 'pointer',
                                            transition: 'all 0.3s ease'
                                        }}
                                        onClick={() => {
                                            setSelectedHorizon(key);
                                            localStorage.setItem('market_horizon', reverseHorizonMap[key]);
                                        }}
                                    >
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                                            <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{h.label} Outlook</div>
                                            <span className={`signal-badge ${h.trade_plan.side.toLowerCase()}`}>
                                                {h.trade_plan.side}
                                            </span>
                                        </div>
                                        <TradeBox
                                            tradePlan={h.trade_plan}
                                            isSaving={saving && selectedHorizon === key}
                                            isSaved={savedHorizons[key]}
                                            onSave={() => {
                                                setSelectedHorizon(key);
                                                handleSaveTrade(key);
                                            }}
                                        />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="card">
                                <div className="empty-state" style={{ padding: '2rem' }}>
                                    <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⏸️</div>
                                    <div>No active trade signals</div>
                                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                                        The AI is waiting for a higher confidence score (≥ 70) before generating a plan.
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Risk check */}
                    {a?.risk_check && (
                        <div className="card">
                            <div className="card-title" style={{ marginBottom: '0.75rem' }}>⚖️ Risk Check</div>
                            <div style={{
                                padding: '0.5rem 0.75rem',
                                borderRadius: 'var(--radius-sm)',
                                background: a.risk_check.allowed ? 'var(--green-soft)' : 'var(--red-soft)',
                                color: a.risk_check.allowed ? 'var(--green)' : 'var(--red)',
                                fontSize: '0.85rem',
                                fontWeight: 600,
                                marginBottom: '0.75rem',
                            }}>
                                {a.risk_check.allowed ? '✅ ' : '❌ '}{a.risk_check.reason}
                            </div>
                            {a.risk_check.details && (
                                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                    {Object.entries(a.risk_check.details).map(([k, v]) => (
                                        <div key={k} className="trade-row" style={{ padding: '0.35rem 0' }}>
                                            <span>{k.replace(/_/g, ' ')}</span>
                                            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                                {typeof v === 'number' ? v.toLocaleString() : String(v)}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Market regime */}
                    <div className="card-delay-4">
                        <div className="card-title" style={{ marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            Market Regime
                            <span className="tooltip-trigger" data-tooltip="The 'Traffic Light' for the entire market. 🟢 Risk-On: BTC is in an uptrend; safe to buy. 🔴 Risk-Off: BTC is in a downtrend; be very cautious even with buy signals.">ℹ️</span>
                        </div>
                        <div style={{ fontSize: '0.9rem', fontWeight: 600, color: a?.market_regime?.includes('On') ? 'var(--green)' : 'var(--red)' }}>
                            {a?.market_regime || 'Unknown'}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                            Based on BTC 4H vs EMA200
                        </div>
                    </div>
                </div>
            </div>
            {/* Whale & Sentiment Hub */}
            <div className="analysis-grid" style={{ marginTop: '1.5rem' }}>
                {/* News & Sentiment */}
                <div className="card">
                    <div className="card-title" style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        📰 News & Sentiment
                        <span className="tooltip-trigger" data-tooltip="Latest headlines and AI-driven sentiment analysis. Bullish news often leads to price pumps.">ℹ️</span>
                    </div>
                    <div className="news-feed">
                        {a?.latest_news?.length > 0 ? a.latest_news.map((n, i) => (
                            <div key={i} className="news-item" style={{
                                padding: '0.75rem 0',
                                borderBottom: i < a.latest_news.length - 1 ? '1px solid var(--border-color)' : 'none',
                                display: 'flex',
                                gap: '1rem',
                                alignItems: 'flex-start'
                            }}>
                                <div style={{
                                    padding: '0.2rem 0.5rem',
                                    borderRadius: '4px',
                                    fontSize: '0.65rem',
                                    fontWeight: 700,
                                    background: n.sentiment === 'Bullish' ? 'var(--green-soft)' : n.sentiment === 'Bearish' ? 'var(--red-soft)' : 'var(--bg-tertiary)',
                                    color: n.sentiment === 'Bullish' ? 'var(--green)' : n.sentiment === 'Bearish' ? 'var(--red)' : 'var(--text-muted)',
                                    textTransform: 'uppercase'
                                }}>
                                    {n.sentiment}
                                </div>
                                <div>
                                    <div style={{ fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.2rem' }}>{n.title}</div>
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Source: {n.source}</div>
                                </div>
                            </div>
                        )) : (
                            <div className="empty-state" style={{ padding: '1rem' }}>No recent news found</div>
                        )}
                    </div>
                </div>

                {/* Whale Tracker (Large Trades) */}
                <div className="card">
                    <div className="card-title" style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        🐋 Whale Tracker
                        <span className="tooltip-trigger" data-tooltip="Real-time monitoring of trades &gt; $100,000. Large buys (Green) indicate whale accumulation; large sells (Red) indicate distribution.">ℹ️</span>
                    </div>
                    <div className="whale-trades">
                        {a?.large_trades?.length > 0 ? a.large_trades.map((t, i) => (
                            <div key={i} className="trade-row" style={{
                                padding: '0.75rem 0',
                                borderBottom: i < a.large_trades.length - 1 ? '1px solid var(--border-color)' : 'none',
                                display: 'grid',
                                gridTemplateColumns: '45px 1fr auto',
                                gap: '0.75rem',
                                alignItems: 'center'
                            }}>
                                {/* Column 1: Badge */}
                                <div style={{
                                    color: t.side === 'BUY' ? 'var(--green)' : 'var(--red)',
                                    fontWeight: 800,
                                    fontSize: '0.65rem',
                                    background: t.side === 'BUY' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                                    padding: '0.2rem 0',
                                    borderRadius: '4px',
                                    textAlign: 'center',
                                    textTransform: 'uppercase'
                                }}>
                                    {t.side}
                                </div>

                                {/* Column 2: Amount + Price */}
                                <div style={{ display: 'flex', flexDirection: 'column' }}>
                                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                                        ${t.amount_usd.toLocaleString()}
                                    </span>
                                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                                        @{t.price.toLocaleString()}
                                    </span>
                                </div>

                                {/* Column 3: Time + Date */}
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                                    <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                                        {new Date(t.time).toLocaleTimeString(undefined, {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                            hour12: false
                                        })}
                                    </span>
                                    <span style={{ fontSize: '0.6rem', color: 'var(--text-muted)', opacity: 0.6 }}>
                                        {new Date(t.time).toLocaleDateString(undefined, {
                                            month: 'short', day: 'numeric'
                                        })}
                                    </span>
                                </div>
                            </div>
                        )) : (
                            <div className="empty-state" style={{ padding: '2rem', textAlign: 'center' }}>
                                <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>🌊</div>
                                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Watching for large trades (&gt; $100k)…</div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
