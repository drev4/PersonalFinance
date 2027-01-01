import { z } from 'zod';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Accepts date-only (YYYY-MM-DD, read as midnight UTC) and full ISO datetime strings. */
export const flexDate = z.string().transform((s, ctx) => {
  const d = new Date(DATE_ONLY.test(s) ? `${s}T00:00:00.000Z` : s);
  if (isNaN(d.getTime())) {
    ctx.addIssue({ code: 'custom', message: 'Invalid date format' });
    return z.NEVER;
  }
  return d;
});

/** MongoDB ObjectId in its 24-character hex form. */
export const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');

/** Positive integer coming from a query string. */
export const positiveIntQuery = z.coerce.number().int().positive();
