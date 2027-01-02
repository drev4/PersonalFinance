import axios from 'axios';
import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('../../../config/redis.js', async () => {
  const { default: IORedisMock } = await import('ioredis-mock');
  const instance = new IORedisMock();
  return { getRedisClient: () => instance };
});

import { getQuoteByIsin } from '../integrations/yahoo.client.js';

const get = vi.spyOn(axios, 'get');
const serve = (symbol: string, meta: object) =>
  get.mockImplementation(async (url) => ({
    data: url.includes('/search')
      ? { quotes: [{ symbol }] }
      : { chart: { result: [{ meta: { regularMarketTime: 1_800_000_000, ...meta } }] } },
  }));

beforeEach(() => {
  get.mockReset();
});

it('reads the price in cents and asks only once', async () => {
  serve('ACME.ST', { currency: 'SEK', regularMarketPrice: 276.5 });
  const quote = { price: 27650, currency: 'SEK', at: '2027-01-15T08:00:00.000Z' };
  expect(await getQuoteByIsin('SE0000000014')).toEqual(quote);
  expect(await getQuoteByIsin('SE0000000014')).toEqual(quote);
  expect(get).toHaveBeenCalledTimes(2);
});

it('knows that London quotes in pence', async () => {
  serve('WRLD.L', { currency: 'GBp', regularMarketPrice: 3553 });
  expect(await getQuoteByIsin('IE0000000017')).toMatchObject({ price: 3553, currency: 'GBP' });
});

it('tries once more when told to slow down', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout'], shouldAdvanceTime: true, advanceTimeDelta: 1000 });
  serve('ACME.DE', { currency: 'EUR', regularMarketPrice: 10 });
  get.mockRejectedValueOnce(
    Object.assign(new Error('429'), { isAxiosError: true, response: { status: 429 } }),
  );
  expect(await getQuoteByIsin('DE0000000013')).toMatchObject({ price: 1000 });
  expect(get).toHaveBeenCalledTimes(3);
  vi.useRealTimers();
});

it('gives nothing when it fails or finds nothing', async () => {
  get.mockRejectedValueOnce(new Error('down'));
  expect(await getQuoteByIsin('FR0000000011')).toBeNull();
  get.mockResolvedValueOnce({ data: { quotes: [] } });
  expect(await getQuoteByIsin('FR0000000011')).toBeNull();
});
