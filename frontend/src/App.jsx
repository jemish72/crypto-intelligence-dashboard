import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import Dashboard from './pages/Dashboard';
import Market from './pages/Market';
import BuySignals from './pages/BuySignals';
import SellSignals from './pages/SellSignals';
import Stablecoins from './pages/Stablecoins';
import CoinPage from './pages/CoinPage';
import TradesPage from './pages/TradesPage';
import Backtest from './pages/Backtest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30000, // 30 seconds
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export default function App() {
  const [collapsed, setCollapsed] = React.useState(window.innerWidth < 1200);

  React.useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1200) {
        setCollapsed(true);
      } else {
        setCollapsed(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <div className="app-container">
          <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} />
          <div className={`main-content ${collapsed ? 'collapsed' : ''}`}>
            <TopBar />
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/market" element={<Market />} />
              <Route path="/buy" element={<BuySignals />} />
              <Route path="/sell" element={<SellSignals />} />
              <Route path="/stablecoins" element={<Stablecoins />} />
              <Route path="/coin/:symbol" element={<CoinPage />} />
              <Route path="/trades" element={<TradesPage />} />
              <Route path="/performance" element={<TradesPage />} />
              <Route path="/backtest" element={<Backtest />} />
            </Routes>
          </div>
        </div>
      </BrowserRouter>
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
