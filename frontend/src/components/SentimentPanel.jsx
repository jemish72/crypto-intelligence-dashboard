import React from 'react';

const SentimentPanel = ({ sentimentData, symbol }) => {
    if (!sentimentData) return null;

    const { fear_greed, rainbow } = sentimentData;
    const isBTC = symbol?.includes('BTC');

    return (
        <div className="card fade-in">
            <div className="card-title" style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                🎭 Market Sentiment
                <span className="tooltip-trigger" data-tooltip="Market-wide sentiment index and BTC valuation bands.">ℹ️</span>
            </div>

            <div className="sentiment-grid" style={{ display: 'grid', gridTemplateColumns: isBTC ? '1fr 1fr' : '1fr', gap: '1rem' }}>
                {/* Fear & Greed */}
                {fear_greed && (
                    <div className="sentiment-item" style={{ textAlign: 'center', padding: '1rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)' }}>
                        <div className="indicator-label" style={{ marginBottom: '0.5rem', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.25rem' }}>
                            Fear & Greed
                            <span className="tooltip-trigger" data-tooltip="0 (Extreme Fear) to 100 (Extreme Greed). Contrarian indicator.">ℹ️</span>
                        </div>
                        <div style={{
                            fontSize: '2rem',
                            fontWeight: 800,
                            color: fear_greed.value < 30 ? 'var(--green)' : fear_greed.value > 70 ? 'var(--red)' : 'var(--yellow)'
                        }}>
                            {fear_greed.value}
                        </div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                            {fear_greed.label}
                        </div>
                    </div>
                )}

                {/* Rainbow Chart (BTC Only) */}
                {isBTC && rainbow && (
                    <div className="sentiment-item" style={{ textAlign: 'center', padding: '1rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)' }}>
                        <div className="indicator-label" style={{ marginBottom: '0.5rem', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.25rem' }}>
                            Rainbow Zone
                            <span className="tooltip-trigger" data-tooltip="Long-term logarithmic regression bands for BTC valuation.">ℹ️</span>
                        </div>
                        <div style={{
                            fontSize: '1.2rem',
                            fontWeight: 800,
                            color: rainbow.color,
                            textShadow: '0 0 10px rgba(0,0,0,0.5)'
                        }}>
                            {rainbow.zone}
                        </div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                            {rainbow.label}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default SentimentPanel;
