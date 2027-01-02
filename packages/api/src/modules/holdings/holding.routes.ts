import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { requireAuth } from '../../middlewares/authenticate.js';
import { findById } from './holding.repository.js';
import {
  getUserHoldings,
  createHolding,
  updateHolding,
  deleteHolding,
  searchTicker,
  importFromCsv,
  getPortfolioSummary,
  addHoldingIncome,
  getHoldingIncomeHistory,
  HoldingError,
} from './holding.service.js';
import { OPERATION_TYPES } from './investmentOperation.model.js';
import {
  getHoldingOperations,
  getPerformance,
  importOperations,
} from './investmentOperation.service.js';

// ---------------------------------------------------------------------------
// Validation schemas
// ---------------------------------------------------------------------------

const AssetTypeEnum = z.enum(['crypto', 'stock', 'etf', 'bond']);
const HoldingSourceEnum = z.enum(['manual', 'binance', 'csv_import']);

const CreateHoldingSchema = z.object({
  accountId: z.string().min(1, 'accountId is required'),
  assetType: AssetTypeEnum,
  symbol: z.string().min(1, 'Symbol is required').max(20).toUpperCase(),
  exchange: z.string().max(20).optional(),
  quantity: z.string().regex(/^\d+(\.\d+)?$/, 'quantity must be a positive decimal string'),
  averageBuyPrice: z.number().int('averageBuyPrice must be an integer (cents)').min(0),
  currency: z.string().length(3, 'currency must be a 3-letter code').toUpperCase(),
  currentPrice: z.number().int().min(0).optional(),
  source: HoldingSourceEnum.default('manual'),
  externalId: z.string().optional(),
});

const UpdateHoldingSchema = z.object({
  accountId: z.string().min(1).optional(),
  assetType: AssetTypeEnum.optional(),
  symbol: z.string().min(1).max(20).toUpperCase().optional(),
  exchange: z.string().max(20).optional(),
  quantity: z
    .string()
    .regex(/^\d+(\.\d+)?$/)
    .optional(),
  averageBuyPrice: z.number().int().min(0).optional(),
  currency: z.string().length(3).toUpperCase().optional(),
  currentPrice: z.number().int().min(0).optional(),
  source: HoldingSourceEnum.optional(),
  externalId: z.string().optional(),
});

/** Fits within Fastify's default 1 MiB body limit. */
const MAX_CSV_LENGTH = 1024 * 1024;

const ImportCsvSchema = z.object({
  accountId: z.string().min(1, 'accountId is required'),
  csvContent: z.string().min(1, 'csvContent is required'),
});

/** Of an import of MAX_OPERATIONS, which does not fit in Fastify's default limit */
const IMPORT_BODY_LIMIT = 5 * 1024 * 1024;
const MAX_OPERATIONS = 5000;

const isTrade = (type: string): boolean => type === 'buy' || type === 'sell';

const ImportOperationsSchema = z.object({
  accountId: z.string().regex(/^[0-9a-f]{24}$/i),
  currency: z.string().length(3).toUpperCase(),
  cashBalance: z.number().int().optional(),
  operations: z
    .array(
      z
        .object({
          externalId: z.string().min(1).max(300),
          type: z.enum(OPERATION_TYPES),
          date: z.iso.datetime().transform((date) => new Date(date)),
          isin: z
            .string()
            .regex(/^[A-Z]{2}[A-Z0-9]{9}\d$/)
            .optional(),
          name: z.string().min(1).max(200).optional(),
          exchange: z.string().min(1).max(20).optional(),
          assetType: z.enum(['stock', 'etf']).optional(),
          quantity: z.number().positive().optional(),
          amount: z.number().int(),
          costs: z.number().int().min(0).optional(),
          notes: z.string().max(200).optional(),
        })
        .refine((op) => !isTrade(op.type) || (op.isin && op.quantity), {
          message: 'Trades need isin and quantity',
        }),
    )
    .min(1)
    .max(MAX_OPERATIONS),
});

const SearchQuerySchema = z.object({
  q: z.string().min(1, 'q (search query) is required'),
  type: z.enum(['crypto', 'stock']),
});

const DividendBodySchema = z.object({
  type: z.enum(['dividend', 'staking']).default('dividend'),
  amount: z.number().int().positive('amount must be a positive integer (cents)'),
  currency: z.string().length(3, 'currency must be a 3-letter code').toUpperCase(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD'),
  notes: z.string().max(200).optional(),
});

// ---------------------------------------------------------------------------
// Error handler
// ---------------------------------------------------------------------------

function handleHoldingError(error: unknown, reply: FastifyReply): void | FastifyReply {
  if (error instanceof HoldingError) {
    return reply.status(error.statusCode).send({
      error: { code: error.code, message: error.message },
    });
  }
  throw error;
}

// ---------------------------------------------------------------------------
// Route registration
// ---------------------------------------------------------------------------

export async function registerHoldingsRoutes(fastify: FastifyInstance): Promise<void> {
  // GET /holdings/search
  // Alias for /holdings/search-ticker
  fastify.get('/holdings/search', { preHandler: requireAuth }, async (request, reply) => {
    const query = SearchQuerySchema.parse(request.query);
    const results = await searchTicker(query.q, query.type);
    return reply.send({ data: results });
  });

  fastify.get('/holdings/search-ticker', { preHandler: requireAuth }, async (request, reply) => {
    const query = SearchQuerySchema.parse(request.query);
    const results = await searchTicker(query.q, query.type);
    return reply.send({ data: results });
  });

  // GET /holdings/portfolio/summary
  // Alias for /holdings/portfolio-summary
  fastify.get(
    '/holdings/portfolio/summary',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = request.user;
      const summary = await getPortfolioSummary(userId);
      return reply.send({ data: summary });
    },
  );

  fastify.get(
    '/holdings/portfolio-summary',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = request.user;
      const summary = await getPortfolioSummary(userId);
      return reply.send({ data: summary });
    },
  );

  // POST /holdings/import-csv  — must be before /:id
  fastify.post(
    '/holdings/import-csv',
    {
      preHandler: requireAuth,
      // Without this the sanitizer would silently cut the file at 10,000 characters
      config: { maxStringLength: MAX_CSV_LENGTH },
    },
    async (request, reply) => {
      const { userId } = request.user;
      const body = ImportCsvSchema.parse(request.body);

      try {
        const result = await importFromCsv(userId, body.accountId, body.csvContent);
        return reply.status(201).send({ data: result });
      } catch (err) {
        return handleHoldingError(err, reply);
      }
    },
  );

  // POST /holdings/import-operations — dated movements of a broker statement
  fastify.post(
    '/holdings/import-operations',
    { preHandler: requireAuth, bodyLimit: IMPORT_BODY_LIMIT },
    async (request, reply) => {
      const body = ImportOperationsSchema.parse(request.body);
      try {
        const result = await importOperations(request.user.userId, body);
        return reply.status(201).send({ data: result });
      } catch (err) {
        return handleHoldingError(err, reply);
      }
    },
  );

  // GET /holdings/performance
  fastify.get('/holdings/performance', { preHandler: requireAuth }, async (request, reply) => {
    return reply.send({ data: await getPerformance(request.user.userId) });
  });

  // GET /holdings/:id/operations
  fastify.get(
    '/holdings/:id([0-9a-fA-F]{24})/operations',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      try {
        return reply.send({ data: await getHoldingOperations(request.user.userId, id) });
      } catch (err) {
        return handleHoldingError(err, reply);
      }
    },
  );

  // GET /holdings
  fastify.get('/holdings', { preHandler: requireAuth }, async (request, reply) => {
    const { userId } = request.user;
    const holdings = await getUserHoldings(userId);
    return reply.send({ data: holdings });
  });

  // POST /holdings
  fastify.post('/holdings', { preHandler: requireAuth }, async (request, reply) => {
    const { userId } = request.user;
    const body = CreateHoldingSchema.parse(request.body);

    try {
      const holding = await createHolding(userId, {
        userId,
        accountId: body.accountId,
        assetType: body.assetType,
        symbol: body.symbol,
        exchange: body.exchange ?? '',
        quantity: body.quantity,
        averageBuyPrice: body.averageBuyPrice,
        currency: body.currency,
        source: body.source,
        ...(body.currentPrice !== undefined ? { currentPrice: body.currentPrice } : {}),
        ...(body.externalId !== undefined ? { externalId: body.externalId } : {}),
      });
      return reply.status(201).send({ data: holding });
    } catch (err) {
      return handleHoldingError(err, reply);
    }
  });

  // GET /holdings/:id
  fastify.get(
    '/holdings/:id([0-9a-fA-F]{24})',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = request.user;
      const { id } = request.params as { id: string };

      const holding = await findById(id, userId);
      if (holding === null) {
        return reply.status(404).send({
          error: { code: 'HOLDING_NOT_FOUND', message: 'Holding not found' },
        });
      }
      return reply.send({ data: holding });
    },
  );

  // PATCH /holdings/:id
  fastify.patch(
    '/holdings/:id([0-9a-fA-F]{24})',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = request.user;
      const { id } = request.params as { id: string };
      const body = UpdateHoldingSchema.parse(request.body);

      try {
        const holding = await updateHolding(userId, id, body);
        return reply.send({ data: holding });
      } catch (err) {
        return handleHoldingError(err, reply);
      }
    },
  );

  // DELETE /holdings/:id
  fastify.delete(
    '/holdings/:id([0-9a-fA-F]{24})',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = request.user;
      const { id } = request.params as { id: string };

      try {
        await deleteHolding(userId, id);
        return reply.status(204).send();
      } catch (err) {
        return handleHoldingError(err, reply);
      }
    },
  );

  // POST /holdings/:id/dividend
  fastify.post(
    '/holdings/:id([0-9a-fA-F]{24})/dividend',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = request.user;
      const { id } = request.params as { id: string };
      const body = DividendBodySchema.parse(request.body);

      try {
        const income = await addHoldingIncome(userId, id, {
          type: body.type,
          amount: body.amount,
          currency: body.currency,
          date: new Date(body.date),
          notes: body.notes,
        });
        return reply.status(201).send({ data: income });
      } catch (err) {
        return handleHoldingError(err, reply);
      }
    },
  );

  // GET /holdings/:id/income
  fastify.get(
    '/holdings/:id([0-9a-fA-F]{24})/income',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = request.user;
      const { id } = request.params as { id: string };

      try {
        const history = await getHoldingIncomeHistory(userId, id);
        return reply.send({ data: history });
      } catch (err) {
        return handleHoldingError(err, reply);
      }
    },
  );
}
