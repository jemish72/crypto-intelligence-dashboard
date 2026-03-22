import React from 'react';

/**
 * Horizontal bars showing the 7-dimension score breakdown.
 */
export default function ScoreBreakdown({ details }) {
    if (!details) return null;

    const dims = ['trend', 'momentum', 'volume', 'structure', 'htf', 'futures', 'volatility'];

    return (
        <div className="score-breakdown">
            {dims.map((dim) => {
                const d = details[dim];
                if (!d) return null;
                const pct = (d.score / d.max) * 100;
                const isGood = pct >= 70;
                const isBad = pct < 40;

                return (
                    <div key={dim} className="score-bar-row">
                        <span className="score-bar-label">{dim === 'htf' ? 'HTF Align' : dim}</span>
                        <div className="score-bar-track">
                            <div
                                className={`score-bar-fill ${isGood ? 'green' : isBad ? 'red' : ''}`}
                                style={{ width: `${pct}%` }}
                            />
                        </div>
                        <span className="score-bar-value">{d.score}/{d.max}</span>
                    </div>
                );
            })}
        </div>
    );
}
