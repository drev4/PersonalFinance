import type { FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import env from '../../config/env.js';
import {
  register,
  login,
  completeTwoFactorLogin,
  refreshTokens,
  logout,
  forgotPassword,
  resetPassword,
  verifyEmail,
  AuthError,
  type AuthResult,
} from './auth.service.js';

// ---- Validation schemas ----------------------------------------------------

const RegisterBodySchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  name: z.string().min(1, 'Name is required').max(100, 'Name is too long').trim(),
});

const LoginBodySchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
  totpCode: z.string().optional(),
});

const TwoFactorLoginBodySchema = z.object({
  tempToken: z.string().min(1, 'Temp token is required'),
  totpCode: z.string().length(6, 'Code must be 6 digits'),
});

const ForgotPasswordBodySchema = z.object({
  email: z.string().email('Invalid email address'),
});

const ResetPasswordBodySchema = z.object({
  token: z.string().min(1, 'Token is required'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
});

const VerifyEmailBodySchema = z.object({
  token: z.string().min(1, 'Token is required'),
});

// ---- Cookie helpers --------------------------------------------------------

const COOKIE_NAME = 'refresh_token';
// Must cover both /auth/refresh and /auth/logout, otherwise the browser never
// sends the cookie on logout and the refresh token is not revoked.
const COOKIE_PATH = '/auth';
const LEGACY_COOKIE_PATH = '/auth/refresh';

function setRefreshCookie(reply: FastifyReply, token: string): void {
  // Drop cookies issued with the old path: browsers would send them first.
  void reply.clearCookie(COOKIE_NAME, { path: LEGACY_COOKIE_PATH });
  void reply.setCookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: COOKIE_PATH,
    maxAge: 7 * 24 * 60 * 60, // 7 days in seconds
  });
}

function clearRefreshCookie(reply: FastifyReply): void {
  void reply.clearCookie(COOKIE_NAME, { path: LEGACY_COOKIE_PATH });
  void reply.clearCookie(COOKIE_NAME, { path: COOKIE_PATH });
}

// ---- Mobile clients --------------------------------------------------------
// Native apps have no httpOnly cookie jar: they identify themselves with the
// `X-Client-Type: mobile` header and carry the refresh token in the body.

const RefreshBodySchema = z.object({ refreshToken: z.string().min(1) });

function isMobileClient(request: FastifyRequest): boolean {
  return request.headers['x-client-type'] === 'mobile';
}

function refreshTokenFromBody(request: FastifyRequest): string | undefined {
  const parsed = RefreshBodySchema.safeParse(request.body);
  return parsed.success ? parsed.data.refreshToken : undefined;
}

function refreshTokenFrom(request: FastifyRequest): string | undefined {
  return refreshTokenFromBody(request) ?? request.cookies[COOKIE_NAME];
}

function sendSession(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: number,
  result: AuthResult,
): FastifyReply {
  const { user, accessToken, refreshToken } = result;
  if (isMobileClient(request)) {
    return reply.status(statusCode).send({ data: { user, accessToken, refreshToken } });
  }
  setRefreshCookie(reply, refreshToken);
  return reply.status(statusCode).send({ data: { user, accessToken } });
}

// ---- Error handling --------------------------------------------------------

function handleAuthError(err: unknown, reply: FastifyReply): FastifyReply {
  if (err instanceof AuthError) {
    return reply.status(err.statusCode).send({
      error: { code: err.code, message: err.message },
    });
  }

  // Anything else goes to the global handler, which logs it.
  throw err;
}

// ---- Handlers --------------------------------------------------------------

export async function registerHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const parsed = RegisterBodySchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request body',
        details: parsed.error.flatten(),
      },
    });
  }

  try {
    const result = await register(parsed.data);
    return sendSession(request, reply, 201, result);
  } catch (err) {
    return handleAuthError(err, reply);
  }
}

export async function loginHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const parsed = LoginBodySchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request body',
        details: parsed.error.flatten(),
      },
    });
  }

  try {
    const result = await login(parsed.data);
    if ('requiresTwoFactor' in result) {
      return reply.status(200).send({
        data: { requiresTwoFactor: true, tempToken: result.tempToken },
      });
    }
    return sendSession(request, reply, 200, result);
  } catch (err) {
    return handleAuthError(err, reply);
  }
}

export async function twoFactorLoginHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const parsed = TwoFactorLoginBodySchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request body',
        details: parsed.error.flatten(),
      },
    });
  }

  try {
    const result = await completeTwoFactorLogin(parsed.data.tempToken, parsed.data.totpCode);
    return sendSession(request, reply, 200, result);
  } catch (err) {
    return handleAuthError(err, reply);
  }
}

export async function refreshHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const token = refreshTokenFrom(request);
  if (token === undefined || token === '') {
    return reply.status(401).send({
      error: { code: 'MISSING_REFRESH_TOKEN', message: 'Refresh token is required' },
    });
  }

  try {
    const tokens = await refreshTokens(token);
    // The new token travels the same way the old one did. Keying this on the body
    // (not on a header) keeps an XSS from reading a cookie-held token.
    if (refreshTokenFromBody(request) !== undefined) {
      return reply.status(200).send({ data: tokens });
    }
    setRefreshCookie(reply, tokens.refreshToken);
    return reply.status(200).send({
      data: { accessToken: tokens.accessToken },
    });
  } catch (err) {
    return handleAuthError(err, reply);
  }
}

export async function logoutHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const token = refreshTokenFrom(request);

  if (token !== undefined && token !== '') {
    try {
      await logout(token);
    } catch {
      // Logout is best-effort; clear cookie regardless
    }
  }

  clearRefreshCookie(reply);
  return reply.status(200).send({ data: { message: 'Logged out successfully' } });
}

export async function forgotPasswordHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const parsed = ForgotPasswordBodySchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request body',
        details: parsed.error.flatten(),
      },
    });
  }

  try {
    await forgotPassword(parsed.data.email);
    // Always return success to prevent user enumeration
    return reply.status(200).send({
      data: {
        message: 'If an account with that email exists, a password reset link has been sent.',
      },
    });
  } catch (err) {
    return handleAuthError(err, reply);
  }
}

export async function resetPasswordHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const parsed = ResetPasswordBodySchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request body',
        details: parsed.error.flatten(),
      },
    });
  }

  try {
    await resetPassword(parsed.data.token, parsed.data.newPassword);
    clearRefreshCookie(reply);
    return reply.status(200).send({
      data: { message: 'Password has been reset successfully. Please log in again.' },
    });
  } catch (err) {
    return handleAuthError(err, reply);
  }
}

export async function verifyEmailHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const parsed = VerifyEmailBodySchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request body',
        details: parsed.error.flatten(),
      },
    });
  }

  try {
    await verifyEmail(parsed.data.token);
    return reply.status(200).send({
      data: { message: 'Email verified successfully.' },
    });
  } catch (err) {
    return handleAuthError(err, reply);
  }
}
