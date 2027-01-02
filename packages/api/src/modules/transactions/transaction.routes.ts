import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { requireAuth } from '../../middlewares/authenticate.js';
import { flexDate, objectId, positiveIntQuery } from '../../utils/validation.js';
import { scanReceipt } from './receipt.service.js';
import {
  getTransactions,
  getTransaction,
  createTransaction,
  createTransfer,
  updateTransaction,
  deleteTransaction,
  bulkCreate,
  getSpendingByCategory,
  getCashflow,
  getDistinctTags,
  TransactionError,
} from './transaction.service.js';

// ---- Zod schemas -------------------------------------------------------------

const TransactionTypeEnum = z.enum(['income', 'expense', 'transfer', 'adjustment']);
const TransactionSourceEnum = z.enum(['manual', 'binance', 'csv_import', 'adjustment']);

const CreateTransactionSchema = z.object({
  accountId: objectId,
  type: TransactionTypeEnum,
  amount: z.number().int('Amount must be an integer (cents)').positive(),
  currency: z.string().length(3).toUpperCase(),
  date: flexDate,
  description: z.string().min(1).max(500),
  categoryId: objectId.optional(),
  tags: z.array(z.string()).optional(),
  attachments: z.array(z.string()).optional(),
  source: TransactionSourceEnum.optional(),
  externalId: z.string().optional(),
});

const UpdateTransactionSchema = z.object({
  amount: z.number().int('Amount must be an integer (cents)').positive().optional(),
  currency: z.string().length(3).toUpperCase().optional(),
  date: flexDate.optional(),
  description: z.string().min(1).max(500).optional(),
  categoryId: objectId.optional(),
  tags: z.array(z.string()).optional(),
  attachments: z.array(z.string()).optional(),
});

const CreateTransferSchema = z.object({
  fromAccountId: objectId,
  toAccountId: objectId,
  amount: z.number().int('Amount must be an integer (cents)').positive(),
  date: flexDate,
  description: z.string().min(1).max(500),
  currency: z.string().length(3).toUpperCase().optional(),
  exchangeRate: z.number().positive().optional(),
  tags: z.array(z.string()).optional(),
});

/** Room for 5000 movements with long descriptions; Fastify stops at 1 MB by default. */
const MAX_BULK_BYTES = 10 * 1024 * 1024;

const BulkCreateSchema = z
  .object({
    transactions: z
      .array(CreateTransactionSchema.extend({ skipsBalance: z.boolean().optional() }))
      .min(1)
      .max(5000),
    /** Cents, may be negative */
    finalBalance: z.number().int().optional(),
  })
  .refine(
    ({ transactions, finalBalance }) =>
      finalBalance === undefined || new Set(transactions.map((t) => t.accountId)).size === 1,
    { message: 'finalBalance needs all the transactions in one account', path: ['finalBalance'] },
  );

const ListQuerySchema = z.object({
  from: flexDate.optional(),
  to: flexDate.optional(),
  categoryId: objectId.optional(),
  accountId: objectId.optional(),
  type: TransactionTypeEnum.optional(),
  search: z.string().optional(),
  tags: z
    .string()
    .transform((s) => s.split(',').filter(Boolean))
    .optional(),
  uncategorized: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  page: positiveIntQuery.optional(),
  limit: positiveIntQuery.optional(),
});

const SpendingQuerySchema = z.object({
  from: flexDate,
  to: flexDate,
});

const CashflowQuerySchema = z.object({
  months: positiveIntQuery.max(24, 'months must be between 1 and 24').default(6),
});

const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;

const ScanReceiptSchema = z.object({
  image: z.string().min(100),
  mimeType: z.enum(['image/jpeg', 'image/png']).default('image/jpeg'),
});

// ---- Error handler -----------------------------------------------------------

function handleTxError(error: unknown, reply: FastifyReply): void | FastifyReply {
  if (error instanceof TransactionError) {
    return reply.status(error.statusCode).send({
      error: { code: error.code, message: error.message },
    });
  }
  throw error;
}

// ---- Route registration ------------------------------------------------------

export async function registerTransactionRoutes(fastify: FastifyInstance): Promise<void> {
  // GET /transactions/stats/spending-by-category
  fastify.get(
    '/transactions/stats/spending-by-category',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = request.user;
      const query = SpendingQuerySchema.parse(request.query);
      const data = await getSpendingByCategory(userId, query.from, query.to);
      return reply.send({ data });
    },
  );

  // GET /transactions/stats/cashflow
  fastify.get(
    '/transactions/stats/cashflow',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = request.user;
      const query = CashflowQuerySchema.parse(request.query);
      const data = await getCashflow(userId, query.months);
      return reply.send({ data });
    },
  );

  // GET /transactions/tags
  fastify.get('/transactions/tags', { preHandler: requireAuth }, async (request, reply) => {
    const { userId } = request.user;
    const tags = await getDistinctTags(userId);
    return reply.send({ data: tags });
  });

  // GET /transactions
  fastify.get('/transactions', { preHandler: requireAuth }, async (request, reply) => {
    const { userId } = request.user;
    const filters = ListQuerySchema.parse(request.query);
    const result = await getTransactions(userId, filters);
    return reply.send({ data: result });
  });

  // POST /transactions/transfer
  fastify.post('/transactions/transfer', { preHandler: requireAuth }, async (request, reply) => {
    const { userId } = request.user;
    const body = CreateTransferSchema.parse(request.body);

    try {
      const result = await createTransfer(userId, body);
      return reply.status(201).send({ data: result });
    } catch (err) {
      return handleTxError(err, reply);
    }
  });

  // POST /transactions/bulk
  fastify.post(
    '/transactions/bulk',
    { preHandler: requireAuth, bodyLimit: MAX_BULK_BYTES },
    async (request, reply) => {
      const { userId } = request.user;
      const body = BulkCreateSchema.parse(request.body);

      try {
        const result = await bulkCreate(
          userId,
          body.transactions.map((t) => ({ ...t, userId })),
          body.finalBalance,
        );
        return reply.status(201).send({ data: result });
      } catch (err) {
        return handleTxError(err, reply);
      }
    },
  );

  // POST /transactions
  fastify.post('/transactions', { preHandler: requireAuth }, async (request, reply) => {
    const { userId } = request.user;
    const body = CreateTransactionSchema.parse(request.body);

    try {
      const tx = await createTransaction(userId, { ...body, userId });
      return reply.status(201).send({ data: tx });
    } catch (err) {
      return handleTxError(err, reply);
    }
  });

  // GET /transactions/:id
  fastify.get(
    '/transactions/:id([0-9a-fA-F]{24})',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = request.user;
      const { id } = request.params as { id: string };

      try {
        const tx = await getTransaction(userId, id);
        return reply.send({ data: tx });
      } catch (err) {
        return handleTxError(err, reply);
      }
    },
  );

  // PATCH /transactions/:id
  fastify.patch(
    '/transactions/:id([0-9a-fA-F]{24})',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = request.user;
      const { id } = request.params as { id: string };
      const body = UpdateTransactionSchema.parse(request.body);

      try {
        const tx = await updateTransaction(userId, id, body);

        return reply.send({ data: tx });
      } catch (err) {
        return handleTxError(err, reply);
      }
    },
  );

  // DELETE /transactions/:id
  fastify.delete(
    '/transactions/:id([0-9a-fA-F]{24})',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { userId } = request.user;
      const { id } = request.params as { id: string };

      try {
        await deleteTransaction(userId, id);
        return reply.status(204).send();
      } catch (err) {
        return handleTxError(err, reply);
      }
    },
  );

  // POST /transactions/scan-receipt
  fastify.post(
    '/transactions/scan-receipt',
    {
      preHandler: requireAuth,
      bodyLimit: MAX_RECEIPT_BYTES,
      // Base64 photos are far longer than the default string cap
      config: { maxStringLength: MAX_RECEIPT_BYTES },
    },
    async (request, reply) => {
      const { image } = ScanReceiptSchema.parse(request.body);
      try {
        const result = await scanReceipt(image);
        return reply.send({ data: result });
      } catch (err) {
        return handleTxError(err, reply);
      }
    },
  );
}
