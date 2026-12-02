import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import {
  BCV_POLL_INTERVAL_MS,
  FALLBACK_BCV_RATE,
  type BcvRateSource,
  fetchBcvRate,
  formatBs,
  formatPriceDual,
  formatUsd,
  usdToBs,
} from '../lib/bcvRate';

type BcvRateContextType = {
  rate: number;
  loading: boolean;
  isRefreshing: boolean;
  lastUpdated: Date | null;
  usingFallback: boolean;
  source: BcvRateSource;
  refresh: () => Promise<void>;
  usdToBs: (usd: number) => number;
  formatUsd: (usd: number) => string;
  formatBs: (bs: number) => string;
  formatPriceDual: (usd: number) => string;
};

const BcvRateContext = createContext<BcvRateContextType | undefined>(undefined);

export function BcvRateProvider({ children }: { children: ReactNode }) {
  const [rate, setRate] = useState(FALLBACK_BCV_RATE);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [usingFallback, setUsingFallback] = useState(true);
  const [source, setSource] = useState<BcvRateSource>('fallback');
  const mountedRef = useRef(true);

  const refresh = useCallback(async () => {
    if (!mountedRef.current) return;
    setIsRefreshing(true);
    const result = await fetchBcvRate();
    if (!mountedRef.current) return;
    setRate(result.rate);
    setUsingFallback(!result.fromApi);
    setSource(result.source);
    setLastUpdated(new Date());
    setLoading(false);
    setIsRefreshing(false);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    const interval = setInterval(() => void refresh(), BCV_POLL_INTERVAL_MS);
    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => {
      mountedRef.current = false;
      clearInterval(interval);
      appStateSub.remove();
    };
  }, [refresh]);

  const value = useMemo<BcvRateContextType>(
    () => ({
      rate,
      loading,
      isRefreshing,
      lastUpdated,
      usingFallback,
      source,
      refresh,
      usdToBs: (usd: number) => usdToBs(usd, rate),
      formatUsd,
      formatBs,
      formatPriceDual: (usd: number) => formatPriceDual(usd, rate),
    }),
    [rate, loading, isRefreshing, lastUpdated, usingFallback, source, refresh]
  );

  return <BcvRateContext.Provider value={value}>{children}</BcvRateContext.Provider>;
}

export function useBcvRate() {
  const ctx = useContext(BcvRateContext);
  if (!ctx) {
    throw new Error('useBcvRate debe usarse dentro de BcvRateProvider');
  }
  return ctx;
}
