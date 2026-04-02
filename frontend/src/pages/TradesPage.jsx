import React, { useState, useEffect } from 'react';
import { getTrades, updateTrade, getPerformance } from '../services/api';
import useWebSocket from '../hooks/useWebSocket';

function LiveTradeRow({ trade }) {
    const { price: livePrice } = useWebSocket(trade.symbol);
    const isBuy = trade.side === 'BUY';
    const entry = trade.entry_price;
    const target = trade.target;
    const stop = trade.stop_loss;

    let pnlPct = 0;
    if (livePrice && entry) {
        pnlPct = isBuy
            ? ((livePrice - entry) / entry) * 100
            : ((entry - livePrice) / entry) * 100;
    }

    // Calculate progress towards target or stop
    let progress = 0;
    if (livePrice && entry && target && stop) {
        if (isBuy) {
            if (livePrice >= entry) {
                // Progress towards target
                progress = Math.min(100, ((livePrice - entry) / (target - entry)) * 100);
            } else {
                // Progress towards stop (negative)
                progress = Math.max(-100, ((livePrice - entry) / (entry - stop)) * 100);
            }
        } else {
            if (livePrice <= entry) {
                // Progress towards target
                progress = Math.min(100, ((entry - livePrice) / (entry - target)) * 100);
            } else {
                // Progress towards stop (negative)
                progress = Math.max(-100, ((entry - livePrice) / (stop - entry)) * 100);
            }
        }
    }

    return (
        <div style={{ marginTop: '0.75rem', padding: '0.75rem', background: 'rgba(255,255,255,0.02)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>LIVE PRICE</div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, color: 'var(--text-primary)' }}>
                        ${livePrice?.toLocaleString(undefined, { maximumFractionDigits: 6 }) || '---'}
                    </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>UNREALIZED P&L</div>
                    <div style={{
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 900,
                        fontSize: '1rem',
                        color: pnlPct >= 0 ? 'var(--green)' : 'var(--red)'
                    }}>
                        {pnlPct >= 0 ? '+' : ''}{pnlPct.toFixed(2)}%
                    </div>
                </div>
            </div>

            {/* Progress Bar */}
            <div style={{ height: '6px', background: 'var(--bg-tertiary)', borderRadius: '3px', overflow: 'hidden', position: 'relative', marginBottom: '0.25rem' }}>
                <div style={{
                    position: 'absolute',
                    left: '50%',
                    top: 0,
                    bottom: 0,
                    width: `${Math.abs(progress) / 2}%`,
                    background: progress >= 0 ? 'var(--green)' : 'var(--red)',
                    transform: progress >= 0 ? 'none' : 'translateX(-100%)',
                    transition: 'all 0.3s ease'
                }} />
                <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: '2px', background: 'var(--text-muted)', transform: 'translateX(-50%)' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                <span>STOP</span>
                <span>ENTRY</span>
                <span>TARGET</span>
            </div>
        </div>
    );
}


/**
 * Trade journal + performance stats page.
 */
export default function TradesPage() {
    const [trades, setTrades] = useState([]);
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState('journal');
    const [sortKey, setSortKey] = useState('created_at');
    const [sortDir, setSortDir] = useState('desc');

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [tradesData, perfData] = await Promise.allSettled([
                getTrades(),
                getPerformance(),
            ]);
            if (tradesData.status === 'fulfilled') setTrades(tradesData.value.trades || []);
            if (perfData.status === 'fulfilled') setStats(perfData.value);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const sortedTrades = [...trades].sort((a, b) => {
        let valA = a[sortKey];
        let valB = b[sortKey];

        if (sortKey === 'created_at') {
            valA = new Date(valA).getTime();
            valB = new Date(valB).getTime();
        }

        if (valA < valB) return sortDir === 'asc' ? -1 : 1;
        if (valA > valB) return sortDir === 'asc' ? 1 : -1;
        return 0;
    });

    const handleClose = async (tradeId, result) => {
        try {
            await updateTrade(tradeId, { result, pnl: result === 'WIN' ? 100 : -50 });
            loadData();
        } catch (err) {
            alert(err.message);
        }
    };

    if (loading) {
        return (
            <div className="page">
                <div className="loading-container">
                    <div className="spinner" />
                    <div className="loading-text">Loading trades…</div>
                </div>
            </div>
        );
    }

    return (
        <div className="page">
            <div className="fade-in" style={{ marginBottom: '1.5rem' }}>
                <h1 style={{ fontSize: '1.6rem', fontWeight: 800, letterSpacing: '-0.03em' }}>
                    Trade Journal
                </h1>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                    Track your trades, review performance, and improve
                </p>
            </div>

            {/* Tabs */}
            <div className="tabs">
                <button className={`tab ${tab === 'journal' ? 'active' : ''}`} onClick={() => setTab('journal')}>
                    📋 Journal
                </button>
                <button className={`tab ${tab === 'performance' ? 'active' : ''}`} onClick={() => setTab('performance')}>
                    📈 Performance
                </button>
            </div>

            {tab === 'performance' && stats && (
                <div className="fade-in">
                    <div className="stats-grid" style={{ marginBottom: '1.5rem' }}>
                        <div className="stat-card">
                            <div className="stat-value">{stats.total_trades}</div>
                            <div className="stat-label">Total Trades</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-value" style={{ color: 'var(--green)' }}>{stats.wins}</div>
                            <div className="stat-label">Wins</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-value" style={{ color: 'var(--red)' }}>{stats.losses}</div>
                            <div className="stat-label">Losses</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-value" style={{ color: stats.win_rate >= 50 ? 'var(--green)' : 'var(--red)' }}>
                                {stats.win_rate}%
                            </div>
                            <div className="stat-label">Win Rate</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-value" style={{ color: stats.total_pnl >= 0 ? 'var(--green)' : 'var(--red)' }}>
                                ${stats.total_pnl}
                            </div>
                            <div className="stat-label">Total P&L</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-value">${stats.avg_pnl}</div>
                            <div className="stat-label">Avg P&L</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-value">{stats.avg_rr}</div>
                            <div className="stat-label">Avg R:R</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-value" style={{ color: 'var(--red)' }}>${stats.max_drawdown}</div>
                            <div className="stat-label">Max Drawdown</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-value" style={{ color: 'var(--green)' }}>${stats.best_trade}</div>
                            <div className="stat-label">Best Trade</div>
                        </div>
                    </div>
                </div>
            )}

            {tab === 'journal' && (
                <div className="fade-in">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                            {trades.length} trades recorded
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Sort by:</span>
                            <select
                                className="form-select"
                                style={{ width: 'auto', padding: '0.2rem 0.5rem', fontSize: '0.75rem' }}
                                value={sortKey}
                                onChange={(e) => setSortKey(e.target.value)}
                            >
                                <option value="created_at">Date</option>
                                <option value="symbol">Symbol</option>
                                <option value="pnl">P&L</option>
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
                    </div>

                    {trades.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-state-icon">📋</div>
                            <div>No trades yet</div>
                            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                                Analyze a coin and save a trade plan to get started
                            </div>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            {sortedTrades.map((trade) => (
                                <div key={trade.id} className="card" style={{ padding: '1rem' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '1rem' }}>
                                                {trade.symbol?.replace('USDT', '')}
                                            </span>
                                            <span className={`signal-badge ${trade.side?.toLowerCase() === 'buy' ? 'buy' : 'sell'}`}>
                                                {trade.side}
                                            </span>
                                            <span className={`score-badge ${trade.result === 'WIN' ? 'high' :
                                                trade.result === 'LOSS' ? 'low' : 'medium'
                                                }`}>
                                                {trade.result}
                                            </span>
                                        </div>
                                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                            {new Date(trade.created_at).toLocaleDateString()}
                                        </span>
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: '0.5rem', fontSize: '0.82rem' }}>
                                        <div>
                                            <span style={{ color: 'var(--text-muted)' }}>Entry: </span>
                                            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>${trade.entry_price}</span>
                                        </div>
                                        <div>
                                            <span style={{ color: 'var(--text-muted)' }}>Stop: </span>
                                            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--red)' }}>${trade.stop_loss}</span>
                                        </div>
                                        <div>
                                            <span style={{ color: 'var(--text-muted)' }}>Target: </span>
                                            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--green)' }}>${trade.target}</span>
                                        </div>
                                        <div>
                                            <span style={{ color: 'var(--text-muted)' }}>R:R </span>
                                            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>1:{trade.rr_ratio}</span>
                                        </div>
                                        <div>
                                            <span style={{ color: 'var(--text-muted)' }}>Score: </span>
                                            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{trade.score}</span>
                                        </div>
                                        {trade.pnl !== 0 && (
                                            <div>
                                                <span style={{ color: 'var(--text-muted)' }}>P&L: </span>
                                                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: trade.pnl >= 0 ? 'var(--green)' : 'var(--red)' }}>
                                                    ${trade.pnl}
                                                </span>
                                            </div>
                                        )}
                                    </div>

                                    {trade.result === 'OPEN' && (
                                        <>
                                            <LiveTradeRow trade={trade} />
                                            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
                                                <button className="btn btn-success btn-sm" onClick={() => handleClose(trade.id, 'WIN')}>
                                                    ✅ Win
                                                </button>
                                                <button className="btn btn-danger btn-sm" onClick={() => handleClose(trade.id, 'LOSS')}>
                                                    ❌ Loss
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
