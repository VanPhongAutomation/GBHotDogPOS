import { useEffect, useState } from 'react';

export type CurrencyCode = 'VND' | 'USD';

export interface CurrencyState {
  currency: CurrencyCode;
  vndPerUsd: number;
  updatedAt: string | null;
  source: 'live' | 'cache' | 'fallback';
  loading: boolean;
  error: string | null;
}

const CURRENCY_KEY = 'gb_hotdog_currency';
const RATE_CACHE_KEY = 'gb_hotdog_usd_rate_cache';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const FALLBACK_RATE = 25450;

let state: CurrencyState = loadInitialState();
const listeners = new Set<() => void>();

function loadInitialState(): CurrencyState {
  const savedCurrency: CurrencyCode =
    localStorage.getItem(CURRENCY_KEY) === 'USD' ? 'USD' : 'VND';

  try {
    const raw = localStorage.getItem(RATE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Number(parsed.vndPerUsd) > 10000) {
        return {
          currency: savedCurrency,
          vndPerUsd: Number(parsed.vndPerUsd),
          updatedAt: parsed.updatedAt || null,
          source: 'cache',
          loading: false,
          error: null,
        };
      }
    }
  } catch {
    // ignore corrupt cache
  }

  return {
    currency: savedCurrency,
    vndPerUsd: FALLBACK_RATE,
    updatedAt: null,
    source: 'fallback',
    loading: false,
    error: null,
  };
}

function notify() {
  for (const fn of listeners) fn();
}

function setState(patch: Partial<CurrencyState>) {
  state = { ...state, ...patch };
  notify();
}

export function getCurrencyState(): CurrencyState {
  return state;
}

export function setCurrencyMode(next: CurrencyCode) {
  localStorage.setItem(CURRENCY_KEY, next);
  setState({ currency: next });
  if (next === 'USD') {
    refreshUsdRate(false);
  }
}

export function toggleCurrencyMode() {
  setCurrencyMode(state.currency === 'VND' ? 'USD' : 'VND');
}

async function fetchLiveUsdVndFromInternet(): Promise<{ rate: number; updatedAt: string }> {
  // Source 1: Open ExchangeRate API (free, HTTPS, CORS-enabled, reliable)
  const sources = [
    async () => {
      const res = await fetch('https://open.er-api.com/v6/latest/USD', { cache: 'no-store' });
      if (!res.ok) throw new Error('open.er-api failed');
      const data = await res.json();
      const rate = Number(data?.rates?.VND);
      if (!Number.isFinite(rate) || rate < 10000) throw new Error('invalid rate');
      return {
        rate,
        updatedAt: data.time_last_update_utc || new Date().toISOString(),
      };
    },
    // Source 2: Fawazahmed0 Currency API via jsDelivr CDN
    async () => {
      const res = await fetch(
        'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
        { cache: 'no-store' }
      );
      if (!res.ok) throw new Error('jsdelivr currency failed');
      const data = await res.json();
      const rate = Number(data?.usd?.vnd);
      if (!Number.isFinite(rate) || rate < 10000) throw new Error('invalid rate');
      return {
        rate,
        updatedAt: data.date || new Date().toISOString(),
      };
    },
    // Source 3: Backend proxy endpoint (when running against Express/Vercel server)
    async () => {
      const res = await fetch('/api/payments/exchange-rate', { cache: 'no-store' });
      if (!res.ok) throw new Error('backend exchange-rate failed');
      const data = await res.json();
      const rate = Number(data?.vnd_per_usd);
      if (!Number.isFinite(rate) || rate < 10000) throw new Error('invalid rate');
      return {
        rate,
        updatedAt: data.updated_at || new Date().toISOString(),
      };
    },
  ];

  let lastErr: any = null;
  for (const fetcher of sources) {
    try {
      return await fetcher();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Không thể lấy tỉ giá USD/VND từ Internet.');
}

let inFlight: Promise<void> | null = null;

export async function refreshUsdRate(force = false): Promise<void> {
  if (!force) {
    try {
      const raw = localStorage.getItem(RATE_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw);
        if (cached?.fetchedAt && Date.now() - Number(cached.fetchedAt) < CACHE_TTL_MS && Number(cached.vndPerUsd) > 10000) {
          if (state.source === 'fallback') {
            setState({
              vndPerUsd: Number(cached.vndPerUsd),
              updatedAt: cached.updatedAt || null,
              source: 'cache',
            });
          }
          return;
        }
      }
    } catch {
      // ignore
    }
  }

  if (inFlight) return inFlight;

  setState({ loading: true, error: null });
  inFlight = (async () => {
    try {
      const { rate, updatedAt } = await fetchLiveUsdVndFromInternet();
      const roundedRate = Math.round(rate);
      localStorage.setItem(
        RATE_CACHE_KEY,
        JSON.stringify({
          vndPerUsd: roundedRate,
          updatedAt,
          fetchedAt: Date.now(),
        })
      );
      setState({
        vndPerUsd: roundedRate,
        updatedAt,
        source: 'live',
        loading: false,
        error: null,
      });
    } catch (err: any) {
      setState({
        loading: false,
        error: err?.message || 'Không lấy được tỉ giá trực tuyến, dùng tỉ giá dự phòng.',
      });
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

export function formatMoney(amountVnd: number | string | null | undefined): string {
  const n = Number(amountVnd || 0);
  if (state.currency === 'USD') {
    const usd = n / (state.vndPerUsd || FALLBACK_RATE);
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(usd);
  }
  return `${Math.round(n).toLocaleString('vi-VN')}đ`;
}

export function formatVndOnly(amountVnd: number | string | null | undefined): string {
  const n = Number(amountVnd || 0);
  return `${Math.round(n).toLocaleString('vi-VN')}đ`;
}

export function useCurrency(): CurrencyState {
  const [snap, setSnap] = useState<CurrencyState>(state);

  useEffect(() => {
    const onChange = () => setSnap(state);
    listeners.add(onChange);
    // Warm up live rate in background once app loads
    refreshUsdRate(false);
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  return snap;
}
