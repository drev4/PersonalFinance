import { decrypt, encrypt } from '../../utils/crypto.js';
import type { IUser, IUserPreferences } from './user.model.js';
import { UserModel } from './user.model.js';

export interface CreateUserDTO {
  email: string;
  passwordHash: string;
  name: string;
  baseCurrency?: string;
  role?: 'user' | 'admin';
}

export interface UpdateUserDTO {
  name: string;
  baseCurrency: string;
  preferences: { [K in keyof IUserPreferences]?: IUserPreferences[K] | undefined };
}

export async function findByEmail(email: string): Promise<IUser | null> {
  return UserModel.findOne({ email: email.toLowerCase() }).exec();
}

export async function findById(id: string): Promise<IUser | null> {
  return UserModel.findById(id).exec();
}

export async function createUser(data: CreateUserDTO): Promise<IUser> {
  const user = new UserModel({
    email: data.email,
    passwordHash: data.passwordHash,
    name: data.name,
    baseCurrency: data.baseCurrency ?? 'EUR',
    role: data.role ?? 'user',
  });
  return user.save();
}

export async function updateUser(id: string, data: Partial<UpdateUserDTO>): Promise<IUser | null> {
  const updatePayload: Record<string, unknown> = {};

  if (data.name !== undefined) {
    updatePayload['name'] = data.name;
  }
  if (data.baseCurrency !== undefined) {
    updatePayload['baseCurrency'] = data.baseCurrency;
  }
  if (data.preferences !== undefined) {
    // Merge preferences using dot notation to avoid overwriting unspecified fields
    for (const [key, value] of Object.entries(data.preferences)) {
      updatePayload[`preferences.${key}`] = value;
    }
  }

  return UserModel.findByIdAndUpdate(
    id,
    { $set: updatePayload },
    { new: true, runValidators: true },
  ).exec();
}

export async function updateLastLogin(id: string): Promise<void> {
  await UserModel.findByIdAndUpdate(id, { $set: { lastLoginAt: new Date() } }).exec();
}

export async function updatePasswordHash(id: string, passwordHash: string): Promise<void> {
  await UserModel.findByIdAndUpdate(id, { $set: { passwordHash } }).exec();
}

export async function markEmailVerified(id: string): Promise<void> {
  await UserModel.findByIdAndUpdate(id, { $set: { emailVerified: true } }).exec();
}

export async function addPushToken(id: string, token: string): Promise<void> {
  await UserModel.findByIdAndUpdate(id, { $addToSet: { pushTokens: token } }).exec();
}

export async function removePushToken(id: string, token: string): Promise<void> {
  await UserModel.findByIdAndUpdate(id, { $pull: { pushTokens: token } }).exec();
}

export async function getUserPushTokens(id: string): Promise<string[]> {
  const user = await UserModel.findById(id, 'pushTokens').lean().exec();
  return (user as { pushTokens?: string[] } | null)?.pushTokens ?? [];
}

// TOTP secrets are stored encrypted as `enc:<iv>:<data>`. Values without the
// prefix were written before encryption existed and are read as plain text.
const ENCRYPTED_PREFIX = 'enc';

function encodeSecret(secret: string): string {
  const { encryptedData, iv } = encrypt(secret);
  return [ENCRYPTED_PREFIX, iv, encryptedData].join(':');
}

function decodeSecret(stored: string): string {
  const [prefix, iv, data] = stored.split(':');
  if (prefix !== ENCRYPTED_PREFIX || iv === undefined || data === undefined) return stored;
  return decrypt(data, iv);
}

export async function getTwoFactorSecret(id: string): Promise<string | null> {
  const user = await UserModel.findById(id).select('+twoFactorSecret').exec();
  return user?.twoFactorSecret ? decodeSecret(user.twoFactorSecret) : null;
}

export async function setTwoFactorSecret(id: string, secret: string): Promise<void> {
  await UserModel.findByIdAndUpdate(id, {
    $set: { twoFactorSecret: encodeSecret(secret) },
  }).exec();
}

export async function enableTwoFactor(id: string): Promise<void> {
  await UserModel.findByIdAndUpdate(id, { $set: { twoFactorEnabled: true } }).exec();
}

export async function disableTwoFactor(id: string): Promise<void> {
  await UserModel.findByIdAndUpdate(id, {
    $set: { twoFactorEnabled: false },
    $unset: { twoFactorSecret: '' },
  }).exec();
}
