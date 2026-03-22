import React from 'react';

/**
 * Trade plan display — entry, stop, target, RR, position size.
 */
export default function TradeBox({ tradePlan, onSave }) {
    if (!tradePlan) {
        return (
            <div className="trade-box">
                <div className="card-title" style={{ marginBottom: '1rem' }}>Trade Plan</div>
                <div className="empty-state" style={{ padding: '1.5rem' }}>
                    <div style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>⏸️</div>
                    <div>No active trade signal</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                        Score must be ≥ 70 to generate a plan
                    </div>
                </div>
            </div>
        );
    }

    const isBuy = tradePlan.side === 'BUY';

    return (
        <div className="trade-box-content">

            <div style={{
                display: 'flex',
                justifyContent: 'center',
                marginBottom: '1rem',
                padding: '0.4rem',
                borderRadius: 'var(--radius-sm)',
                background: isBuy ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                color: isBuy ? 'var(--green)' : 'var(--red)',
                fontWeight: 800,
                fontSize: '0.75rem',
                letterSpacing: '0.05em'
            }}>
                {isBuy ? '▲ LONG POSITION' : '▼ SHORT POSITION'}
            </div>

            <div className="trade-row">
                <span className="trade-label">Entry</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="trade-value">${tradePlan.entry?.toLocaleString(undefined, { maximumFractionDigits: 6 })}</span>
                    <button
                        className="btn-icon-sm"
                        title="Copy Entry"
                        onClick={(e) => {
                            e.stopPropagation();
                            navigator.clipboard.writeText(tradePlan.entry.toString());
                        }}
                    >
                        📋
                    </button>
                </div>
            </div>

            <div className="trade-row">
                <span className="trade-label">Stop Loss</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="trade-value red">${tradePlan.stop_loss?.toLocaleString(undefined, { maximumFractionDigits: 6 })}</span>
                    <button
                        className="btn-icon-sm"
                        title="Copy Stop Loss"
                        onClick={(e) => {
                            e.stopPropagation();
                            navigator.clipboard.writeText(tradePlan.stop_loss.toString());
                        }}
                    >
                        📋
                    </button>
                </div>
            </div>

            <div className="trade-row">
                <span className="trade-label">Target</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="trade-value green">${tradePlan.target?.toLocaleString(undefined, { maximumFractionDigits: 6 })}</span>
                    <button
                        className="btn-icon-sm"
                        title="Copy Target"
                        onClick={(e) => {
                            e.stopPropagation();
                            navigator.clipboard.writeText(tradePlan.target.toString());
                        }}
                    >
                        📋
                    </button>
                </div>
            </div>

            <div className="trade-row">
                <span className="trade-label">Risk:Reward</span>
                <span className="trade-value" style={{ color: tradePlan.rr_ratio >= 2 ? 'var(--green)' : 'var(--yellow)' }}>
                    1:{tradePlan.rr_ratio}
                </span>
            </div>

            <div className="trade-row">
                <span className="trade-label">Position Size</span>
                <span className="trade-value">{tradePlan.position_size?.toLocaleString(undefined, { maximumFractionDigits: 4 })}</span>
            </div>

            <div className="trade-row">
                <span className="trade-label">Risk Amount</span>
                <span className="trade-value">${tradePlan.risk_amount?.toFixed(2)}</span>
            </div>

            {onSave && (
                <button
                    className={`btn ${isBuy ? 'btn-success' : 'btn-danger'}`}
                    style={{ width: '100%', marginTop: '1rem' }}
                    onClick={onSave}
                >
                    📋 Save to Journal
                </button>
            )}
        </div>
    );
}
