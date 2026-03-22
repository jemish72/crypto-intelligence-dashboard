import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { searchCoins, getMarketStatus } from '../services/api';

export default function TopBar() {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState(null);
    const [regime, setRegime] = useState(null);
    const navigate = useNavigate();
    const searchTimeout = useRef(null);
    const containerRef = useRef(null);

    useEffect(() => {
        getMarketStatus().then(setRegime).catch(() => { });
        const iv = setInterval(() => {
            getMarketStatus().then(setRegime).catch(() => { });
        }, 60000);
        return () => clearInterval(iv);
    }, []);

    useEffect(() => {
        const handler = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setResults(null);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const handleSearch = (e) => {
        const val = e.target.value;
        setQuery(val);
        if (searchTimeout.current) clearTimeout(searchTimeout.current);
        if (val.length < 1) { setResults(null); return; }
        searchTimeout.current = setTimeout(async () => {
            try {
                const data = await searchCoins(val);
                setResults(data);
            } catch { setResults(null); }
        }, 300);
    };

    const goToCoin = (symbol) => {
        let sym = symbol.toUpperCase();
        if (!sym.endsWith('USDT')) sym += 'USDT';
        setQuery('');
        setResults(null);
        navigate(`/coin/${sym}`);
    };

    const isRiskOn = regime?.regime?.includes('On');

    return (
        <div className="top-bar">
            <div className="search-container" ref={containerRef}>
                <span className="search-icon">🔍</span>
                <input
                    id="search-input"
                    className="search-input"
                    type="text"
                    placeholder="Search any coin… (e.g. BTC, SOL, DOGE)"
                    value={query}
                    onChange={handleSearch}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && query) goToCoin(query);
                    }}
                />
                {results && (
                    <div className="search-results">
                        {results.binance?.length > 0 && (
                            <>
                                <div style={{ padding: '0.5rem 1rem', fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
                                    Binance
                                </div>
                                {results.binance.map((c) => (
                                    <div key={c.symbol} className="search-result-item" onClick={() => goToCoin(c.symbol)}>
                                        <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{c.symbol}</span>
                                        <span style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>
                                            ${Number(c.price).toLocaleString()}
                                        </span>
                                    </div>
                                ))}
                            </>
                        )}
                        {results.coingecko?.length > 0 && (
                            <>
                                <div style={{ padding: '0.5rem 1rem', fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
                                    CoinGecko
                                </div>
                                {results.coingecko.map((c) => (
                                    <div key={c.id} className="search-result-item" onClick={() => goToCoin(c.symbol)}>
                                        {c.thumb && <img src={c.thumb} alt="" style={{ width: 20, height: 20, borderRadius: 4 }} />}
                                        <span style={{ fontWeight: 600 }}>{c.name}</span>
                                        <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{c.symbol}</span>
                                        {c.market_cap_rank && (
                                            <span style={{ marginLeft: 'auto', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                                #{c.market_cap_rank}
                                            </span>
                                        )}
                                    </div>
                                ))}
                            </>
                        )}
                        {(!results.binance?.length && !results.coingecko?.length) && (
                            <div className="empty-state" style={{ padding: '1.5rem' }}>No results found</div>
                        )}
                    </div>
                )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                {regime && (
                    <>
                        <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>BTC</div>
                            <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '0.9rem' }}>
                                ${regime.btc_price?.toLocaleString()}
                            </div>
                        </div>
                        <div className={`market-regime-badge ${isRiskOn ? 'risk-on' : 'risk-off'}`}>
                            <span>{isRiskOn ? '🟢' : '🔴'}</span>
                            {regime.regime}
                        </div>
                        {regime.fear_greed && (
                            <div className="market-regime-badge" style={{
                                background: 'var(--bg-tertiary)',
                                color: regime.fear_greed.value < 30 ? 'var(--green)' : regime.fear_greed.value > 70 ? 'var(--red)' : 'var(--yellow)',
                                border: '1px solid var(--border-color)'
                            }}>
                                🎭 {regime.fear_greed.value} {regime.fear_greed.label}
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
