import React from 'react';
import { NavLink, Link } from 'react-router-dom';

export default function Sidebar({ collapsed, setCollapsed }) {
    return (
        <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`} id="sidebar">
            <div className="sidebar-header">
                <Link to="/" className="sidebar-logo">
                    <div className="sidebar-logo-icon">⚡</div>
                    {!collapsed && (
                        <div>
                            <div className="sidebar-logo-text">CryptoIntel</div>
                            <span className="sidebar-logo-sub">Intelligence Dashboard</span>
                        </div>
                    )}
                </Link>
                <button
                    className="sidebar-toggle"
                    onClick={() => setCollapsed(!collapsed)}
                    title={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}
                >
                    {collapsed ? '▶' : '◀'}
                </button>
            </div>

            <nav className="sidebar-nav">
                {!collapsed && <div className="nav-section-title">Main</div>}
                <NavLink
                    to="/"
                    end
                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                    title={collapsed ? "Dashboard" : ""}
                >
                    <span className="nav-link-icon">📊</span>
                    {!collapsed && <span className="nav-link-text">Dashboard</span>}
                </NavLink>
                <NavLink
                    to="/market"
                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                    title={collapsed ? "Market Explorer" : ""}
                >
                    <span className="nav-link-icon">🌐</span>
                    {!collapsed && <span className="nav-link-text">Market</span>}
                </NavLink>
                <NavLink
                    to="/stablecoins"
                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                    title={collapsed ? "Stablecoins" : ""}
                >
                    <span className="nav-link-icon">💵</span>
                    {!collapsed && <span className="nav-link-text">Stablecoins</span>}
                </NavLink>

                {!collapsed && <div className="nav-section-title" style={{ marginTop: '0.75rem' }}>Signals</div>}
                <NavLink
                    to="/buy"
                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                    title={collapsed ? "Buy Signals" : ""}
                >
                    <span className="nav-link-icon">🔥</span>
                    {!collapsed && <span className="nav-link-text">Buy Signals</span>}
                </NavLink>
                <NavLink
                    to="/sell"
                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                    title={collapsed ? "Sell Signals" : ""}
                >
                    <span className="nav-link-icon">📉</span>
                    {!collapsed && <span className="nav-link-text">Sell Signals</span>}
                </NavLink>

                {!collapsed && <div className="nav-section-title" style={{ marginTop: '0.75rem' }}>Quick Analysis</div>}
                {['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'ADAUSDT', 'AVAXUSDT', 'DOTUSDT', 'MATICUSDT', 'LINKUSDT'].map(sym => (
                    <NavLink
                        key={sym}
                        to={`/coin/${sym}`}
                        className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                        title={collapsed ? sym.replace('USDT', '') : ''}
                    >
                        <span className="nav-link-icon">🪙</span>
                        {!collapsed && <span className="nav-link-text">{sym.replace('USDT', '')}</span>}
                    </NavLink>
                ))}

                {!collapsed && <div className="nav-section-title" style={{ marginTop: '0.75rem' }}>Tools</div>}
                <NavLink
                    to="/trades"
                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                    title={collapsed ? "Trade Journal" : ""}
                >
                    <span className="nav-link-icon">📋</span>
                    {!collapsed && <span className="nav-link-text">Trade Journal</span>}
                </NavLink>
                <NavLink
                    to="/performance"
                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                    title={collapsed ? "Performance" : ""}
                >
                    <span className="nav-link-icon">📈</span>
                    {!collapsed && <span className="nav-link-text">Performance</span>}
                </NavLink>
                <NavLink
                    to="/backtest"
                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                    title={collapsed ? "Backtester" : ""}
                >
                    <span className="nav-link-icon">🧪</span>
                    {!collapsed && <span className="nav-link-text">Backtester</span>}
                </NavLink>
            </nav>

            {!collapsed && (
                <div style={{ padding: '1rem', borderTop: '1px solid var(--border-color)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span className="live-dot" />
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Live Data Active</span>
                    </div>
                </div>
            )}
        </aside>
    );
}
