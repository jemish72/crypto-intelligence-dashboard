import React, { useState, useEffect } from 'react';
import { getStablecoins } from '../services/api';

/**
 * Stablecoins Page — dedicated view for stable assets and fiat pairs.
 */
export default function Stablecoins() {
    const [coins, setCoins] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [sortConfig, setSortConfig] = useState({ key: 'volume_24h', direction: 'desc' });

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const data = await getStablecoins();
            setCoins(data.coins || []);
        } catch (err) {
            console.error('Stablecoins load error:', err);
        } finally {
            setLoading(false);
        }
    };

    const requestSort = (key) => {
        let direction = 'desc';
        if (sortConfig.key === key && sortConfig.direction === 'desc') {
            direction = 'asc';
        }
        setSortConfig({ key, direction });
    };

    const formatPrice = (p) => {
        if (p >= 1) return `$${p.toLocaleString(undefined, { maximumFractionDigits: 4 })}`;
        return `$${p.toFixed(6)}`;
    };

    const formatVolume = (v) => {
        if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
        if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
        return `$${v.toLocaleString()}`;
    };

    const sortedCoins = [...coins].sort((a, b) => {
        if (a[sortConfig.key] < b[sortConfig.key]) {
            return sortConfig.direction === 'asc' ? -1 : 1;
        }
        if (a[sortConfig.key] > b[sortConfig.key]) {
            return sortConfig.direction === 'asc' ? 1 : -1;
        }
        return 0;
    });

    const filteredCoins = sortedCoins.filter(c =>
        c.symbol.toLowerCase().includes(searchTerm.toLowerCase())
    );

    if (loading) {
        return (
            <div className="page">
                <div className="loading-container">
                    <div className="spinner" />
                    <div className="loading-text">Fetching stablecoin data…</div>
                </div>
            </div>
        );
    }

    return (
        <div className="page fade-in">
            <div className="section-header">
                <div>
                    <h1 className="section-title">Stablecoins & Fiat</h1>
                    <div className="section-subtitle">Monitoring peg stability and fiat liquidity</div>
                </div>
                <div style={{ display: 'flex', gap: '1rem' }}>
                    <input
                        type="text"
                        placeholder="Search stables..."
                        className="search-input"
                        style={{ width: '200px', margin: 0 }}
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                    <button className="btn btn-outline btn-sm" onClick={loadData}>
                        ↻ Refresh
                    </button>
                </div>
            </div>

            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <table className="market-table">
                    <thead>
                        <tr>
                            <th onClick={() => requestSort('symbol')} style={{ cursor: 'pointer' }}>
                                Asset {sortConfig.key === 'symbol' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                            </th>
                            <th onClick={() => requestSort('price')} style={{ cursor: 'pointer' }}>
                                Price {sortConfig.key === 'price' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                            </th>
                            <th onClick={() => requestSort('change_24h')} style={{ cursor: 'pointer' }}>
                                24h % {sortConfig.key === 'change_24h' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                            </th>
                            <th onClick={() => requestSort('volume_24h')} style={{ cursor: 'pointer' }}>
                                Volume {sortConfig.key === 'volume_24h' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                            </th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredCoins.map((coin) => (
                            <tr key={coin.symbol}>
                                <td>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                        <div className="coin-icon-small">💵</div>
                                        <div style={{ fontWeight: 700 }}>{coin.symbol.replace('USDT', '')}</div>
                                    </div>
                                </td>
                                <td style={{ fontWeight: 600, fontFamily: 'var(--font-mono)' }}>{formatPrice(coin.price)}</td>
                                <td className={Math.abs(coin.change_24h) < 0.1 ? 'positive' : 'negative'}>
                                    {coin.change_24h >= 0 ? '+' : ''}{coin.change_24h.toFixed(3)}%
                                </td>
                                <td style={{ color: 'var(--text-muted)' }}>{formatVolume(coin.volume_24h)}</td>
                                <td>
                                    <span className={`score-badge ${Math.abs(1 - coin.price) < 0.01 ? 'high' : 'low'}`}>
                                        {Math.abs(1 - coin.price) < 0.01 ? 'STABLE' : 'DE-PEGGED'}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="card" style={{ marginTop: '2rem', background: 'rgba(255, 255, 255, 0.02)' }}>
                <h3 style={{ fontSize: '1rem', marginBottom: '1rem' }}>ℹ️ Stablecoin Monitoring</h3>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1.6 }}>
                    This page monitors assets that are pegged to the US Dollar or other fiat currencies.
                    A <strong>STABLE</strong> status means the price is within 1% of its peg.
                    <strong>DE-PEGGED</strong> indicates significant price deviation, which can be a sign of market stress or liquidity issues.
                </p>
            </div>
        </div>
    );
}
