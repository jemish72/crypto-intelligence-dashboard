import React, { useEffect, useRef } from 'react';
import {
    createChart,
    ColorType,
    CandlestickSeries,
    LineSeries,
    HistogramSeries,
} from 'lightweight-charts';

/**
 * TradingView-style candlestick chart with EMA overlays and volume.
 * Uses lightweight-charts v5 API (addSeries with series type).
 */
export default function PriceChart({ chartData, indicators }) {
    const chartRef = useRef(null);
    const containerRef = useRef(null);

    const candleSeriesRef = useRef(null);
    const ema20SeriesRef = useRef(null);
    const ema200SeriesRef = useRef(null);
    const volumeSeriesRef = useRef(null);

    useEffect(() => {
        if (!chartData || !chartData.length || !containerRef.current) return;

        if (!chartRef.current) {
            const chart = createChart(containerRef.current, {
                layout: {
                    background: { type: ColorType.Solid, color: '#1a2332' },
                    textColor: '#94a3b8',
                    fontFamily: "'Inter', sans-serif",
                },
                grid: {
                    vertLines: { color: 'rgba(71, 85, 105, 0.15)' },
                    horzLines: { color: 'rgba(71, 85, 105, 0.15)' },
                },
                crosshair: {
                    mode: 0,
                    vertLine: { color: 'rgba(99, 102, 241, 0.4)', width: 1, style: 2 },
                    horzLine: { color: 'rgba(99, 102, 241, 0.4)', width: 1, style: 2 },
                },
                rightPriceScale: {
                    borderColor: 'rgba(71, 85, 105, 0.3)',
                },
                timeScale: {
                    borderColor: 'rgba(71, 85, 105, 0.3)',
                    timeVisible: true,
                    secondsVisible: false,
                },
                width: containerRef.current.clientWidth,
                height: 360,
            });

            candleSeriesRef.current = chart.addSeries(CandlestickSeries, {
                upColor: '#10b981',
                downColor: '#ef4444',
                borderUpColor: '#10b981',
                borderDownColor: '#ef4444',
                wickUpColor: '#10b981',
                wickDownColor: '#ef4444',
            });

            ema20SeriesRef.current = chart.addSeries(LineSeries, {
                color: '#6366f1',
                lineWidth: 2,
                title: 'EMA20',
            });

            ema200SeriesRef.current = chart.addSeries(LineSeries, {
                color: '#f59e0b',
                lineWidth: 2,
                title: 'EMA200',
                lineStyle: 0,
            });

            volumeSeriesRef.current = chart.addSeries(HistogramSeries, {
                priceFormat: { type: 'volume' },
                priceScaleId: 'volume',
            });

            chart.priceScale('volume').applyOptions({
                scaleMargins: { top: 0.85, bottom: 0 },
            });

            chartRef.current = chart;
            chart.timeScale().fitContent();
        }

        // Update Data
        const candlesTs = chartData.map(d => ({
            time: Math.floor(new Date(d.time).getTime() / 1000),
            open: d.open,
            high: d.high,
            low: d.low,
            close: d.close,
        }));
        candleSeriesRef.current.setData(candlesTs);

        const ema20Data = chartData
            .filter(d => d.ema20 != null)
            .map(d => ({
                time: Math.floor(new Date(d.time).getTime() / 1000),
                value: d.ema20,
            }));
        ema20SeriesRef.current.setData(ema20Data);

        const ema200Data = chartData
            .filter(d => d.ema200 != null)
            .map(d => ({
                time: Math.floor(new Date(d.time).getTime() / 1000),
                value: d.ema200,
            }));
        ema200SeriesRef.current.setData(ema200Data);

        const volumeData = chartData.map(d => ({
            time: Math.floor(new Date(d.time).getTime() / 1000),
            value: d.volume,
            color: d.close >= d.open ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)',
        }));
        volumeSeriesRef.current.setData(volumeData);

        // Resize handler
        const handleResize = () => {
            if (containerRef.current && chartRef.current) {
                chartRef.current.applyOptions({ width: containerRef.current.clientWidth });
            }
        };
        window.addEventListener('resize', handleResize);

        return () => {
            window.removeEventListener('resize', handleResize);
        };
    }, [chartData]);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            if (chartRef.current) {
                chartRef.current.remove();
                chartRef.current = null;
            }
        };
    }, []);

    return (
        <div className="chart-container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <div className="card-title">Price Chart — 1H</div>
                <div style={{ display: 'flex', gap: '1rem', fontSize: '0.75rem' }}>
                    <span style={{ color: '#6366f1' }}>━ EMA20</span>
                    <span style={{ color: '#f59e0b' }}>━ EMA200</span>
                </div>
            </div>
            <div ref={containerRef} id="price-chart" />
        </div>
    );
}
