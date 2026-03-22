import React from 'react';

/**
 * Circular score gauge with animated fill.
 */
export default function ScoreGauge({ score, size = 140 }) {
    const radius = (size - 20) / 2;
    const circumference = 2 * Math.PI * radius;
    const pct = Math.min(Math.max(score, 0), 100) / 100;
    const offset = circumference * (1 - pct);

    let color = '#ef4444'; // red
    if (score >= 70) color = '#10b981'; // green
    else if (score >= 50) color = '#f59e0b'; // yellow
    else if (score >= 30) color = '#3b82f6'; // blue

    return (
        <div className="score-gauge" style={{ width: size, height: size }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                <circle
                    className="score-gauge-track"
                    cx={size / 2} cy={size / 2} r={radius}
                />
                <circle
                    className="score-gauge-fill"
                    cx={size / 2} cy={size / 2} r={radius}
                    stroke={color}
                    strokeDasharray={circumference}
                    strokeDashoffset={offset}
                />
            </svg>
            <div className="score-gauge-text">
                <div className="score-gauge-value" style={{ color }}>{Math.round(score)}</div>
                <div className="score-gauge-label">Score</div>
            </div>
        </div>
    );
}
