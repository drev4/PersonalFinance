import mongoose, { Schema, type Model } from 'mongoose';

export const OPERATION_TYPES = [
  'buy',
  'sell',
  'dividend',
  /** Cash a corporate action leaves, such as the fraction of a share in a split */
  'adjustment',
  'fee',
  'interest',
  'deposit',
  'withdrawal',
] as const;
export type OperationType = (typeof OPERATION_TYPES)[number];

/** A movement of a broker statement. Positions and returns are worked out from these. */
export interface IInvestmentOperation {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  accountId: mongoose.Types.ObjectId;
  /** Same movement, same id, in any file that contains it */
  externalId: string;
  type: OperationType;
  /** Time at the broker written as if it were UTC, so the calendar day never shifts */
  date: Date;
  isin?: string;
  name?: string;
  exchange?: string;
  assetType?: 'stock' | 'etf';
  quantity?: number;
  /** What it moved in the cash of the account: signed cents, costs included */
  amount: number;
  /** Cents of the amount that are commissions */
  costs?: number;
  currency: string;
  notes?: string;
}

const InvestmentOperationSchema = new Schema<IInvestmentOperation>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    accountId: { type: Schema.Types.ObjectId, ref: 'Account', required: true },
    externalId: { type: String, required: true },
    type: { type: String, enum: OPERATION_TYPES, required: true },
    date: { type: Date, required: true },
    isin: { type: String },
    name: { type: String },
    exchange: { type: String },
    assetType: { type: String, enum: ['stock', 'etf'] },
    quantity: { type: Number, min: 0 },
    amount: { type: Number, required: true },
    costs: { type: Number, min: 0 },
    currency: { type: String, required: true },
    notes: { type: String },
  },
  { timestamps: true, versionKey: false },
);

InvestmentOperationSchema.index({ accountId: 1, externalId: 1 }, { unique: true });
InvestmentOperationSchema.index({ userId: 1, type: 1, date: -1 });

export const InvestmentOperationModel: Model<IInvestmentOperation> =
  mongoose.model<IInvestmentOperation>('InvestmentOperation', InvestmentOperationSchema);
