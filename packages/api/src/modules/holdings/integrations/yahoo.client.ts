import axios, { isAxiosError, type AxiosRequestConfig } from 'axios';
import { pino } from 'pino';
import { getRedisClient } from '../../../config/redis.js';

const logger = pino({ name: 'yahoo.client' });

// Not an official API: it may change or refuse requests without notice, so ask little of it
const SEARCH_URL = 'https://query2.finance.yahoo.com/v1/finance/search';
const CHART_URL = 'https://query1.finance.yahoo.com/v8/finance/chart';
const TIMEOUT_MS = 10_000;
const RETRY_MS = 1500;
const SYMBOL_TTL_SECONDS = 30 * 24 * 60 * 60;
const QUOTE_TTL_SECONDS = 60 * 60;

/** Currencies some markets quote in hundredths, which Yahoo gives their own code */
const HUNDREDTHS: Record<string, string> = { GBp: 'GBP', GBX: 'GBP', ZAc: 'ZAR', ILA: 'ILS' };

export interface YahooQuote {
  /** Cents, maybe with decimals */
  price: number;
  currency: string;
  /** ISO. Funds publish theirs a day or two late */
  at: string;
}

interface ChartResponse {
  chart: {
    result?: {
      meta: { currency?: string; regularMarketPrice?: number; regularMarketTime?: number };
    }[];
  };
}

/** Tries once more when told to slow down; after that, the hourly job will come back to it. */
async function get<T>(url: string, params: AxiosRequestConfig['params']): Promise<T> {
  const request = async (): Promise<T> =>
    (await axios.get<T>(url, { params, timeout: TIMEOUT_MS })).data;
  try {
    return await request();
  } catch (err) {
    if (!isAxiosError(err) || err.response?.status !== 429) throw err;
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    return request();
  }
}

async function cached<T>(
  key: string,
  ttl: number,
  load: () => Promise<T | undefined>,
): Promise<T | undefined> {
  const redis = getRedisClient();
  const hit = await redis.get(key).catch(() => null);
  if (hit !== null) return JSON.parse(hit) as T;
  const value = await load();
  if (value !== undefined) {
    await redis.set(key, JSON.stringify(value), 'EX', ttl).catch(() => undefined);
  }
  return value;
}

/** Last price of a security by its ISIN. Never throws: null when there is none. */
export async function getQuoteByIsin(isin: string): Promise<YahooQuote | null> {
  try {
    const symbol = await cached(`yahoo:symbol:${isin}`, SYMBOL_TTL_SECONDS, async () => {
      const data = await get<{ quotes?: { symbol?: string }[] }>(SEARCH_URL, {
        q: isin,
        quotesCount: 5,
        newsCount: 0,
      });
      return data.quotes?.[0]?.symbol;
    });
    if (!symbol) return null;

    const quote = await cached(`yahoo:quote:${symbol}`, QUOTE_TTL_SECONDS, async () => {
      const data = await get<ChartResponse>(`${CHART_URL}/${encodeURIComponent(symbol)}`, {
        range: '1d',
        interval: '1d',
      });
      const meta = data.chart.result?.[0]?.meta;
      if (!meta?.currency || !meta.regularMarketPrice || !meta.regularMarketTime) return undefined;
      const whole = HUNDREDTHS[meta.currency];
      return {
        price: whole ? meta.regularMarketPrice : Number((meta.regularMarketPrice * 100).toFixed(4)),
        currency: whole ?? meta.currency,
        at: new Date(meta.regularMarketTime * 1000).toISOString(),
      };
    });
    return quote ?? null;
  } catch (err) {
    logger.warn({ isin, message: (err as Error).message }, '[Yahoo] Failed to fetch quote');
    return null;
  }
}
