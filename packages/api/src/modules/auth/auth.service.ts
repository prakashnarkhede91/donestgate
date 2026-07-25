import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { UserRole } from '@prisma/client';
import { prisma } from '../../config/database';
import { redis, RedisKeys } from '../../config/redis';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { AppError } from '../../middleware/error.middleware';
import { StatusCodes } from 'http-status-codes';

// ── OTP ──────────────────────────────────────────────────────────

function generateOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit
}

export async function sendOtp(phone: string, role: UserRole): Promise<{ message: string }> {
  // Check rate limit
  const attemptsKey = RedisKeys.otpAttempts(phone);
  const attempts    = parseInt((await redis.get(attemptsKey)) || '0', 10);

  if (attempts >= env.otp.maxAttempts) {
    throw new AppError(
      'Too many OTP requests. Please wait 10 minutes before trying again.',
      StatusCodes.TOO_MANY_REQUESTS
    );
  }

  const otp = generateOtp();

  // Store OTP in Redis (hashed for production; plaintext for dev simplicity)
  await redis.setex(RedisKeys.otp(phone), env.otp.ttlSeconds, otp);
  await redis.setex(attemptsKey, 600, String(attempts + 1)); // 10-min window

  // Upsert user record so phone exists before OTP is used
  await prisma.user.upsert({
    where:  { phone },
    update: { updatedAt: new Date() },
    create: { phone, role },
  });

  if (env.isDev) {
    // In dev: log OTP to console instead of sending SMS (saves cost)
    logger.info(`📱 [DEV] OTP for ${phone}: ${otp}`);
    return { message: `OTP sent to ${phone} (check server logs in dev mode)` };
  }

  // Production: send via Twilio
  try {
    const twilio = require('twilio')(env.twilio.accountSid, env.twilio.authToken);
    await twilio.messages.create({
      body: `Your NestGate verification code is: ${otp}. Valid for 5 minutes. Do not share this OTP.`,
      from: env.twilio.phone,
      to:   phone,
    });
  } catch (err: any) {
    logger.error('Twilio SMS failed', { phone, error: err.message });
    throw new AppError('Failed to send OTP. Please try again.', StatusCodes.SERVICE_UNAVAILABLE);
  }

  return { message: `OTP sent to ${phone}` };
}

export async function verifyOtp(
  phone: string,
  otp: string,
  fcmToken?: string
): Promise<{ accessToken: string; refreshToken: string; user: object; isNewUser: boolean }> {
  const storedOtp = await redis.get(RedisKeys.otp(phone));

  if (!storedOtp) {
    throw new AppError('OTP expired. Please request a new one.', StatusCodes.GONE);
  }

  if (storedOtp !== otp) {
    throw new AppError('Invalid OTP. Please check and try again.', StatusCodes.UNAUTHORIZED);
  }

  // OTP consumed – delete immediately
  await redis.del(RedisKeys.otp(phone));
  await redis.del(RedisKeys.otpAttempts(phone));

  // Fetch user
  const user = await prisma.user.findUnique({
    where: { phone },
    include: {
      resident: { include: { flat: { include: { block: true } } } },
      guard:    true,
    },
  });

  if (!user) {
    throw new AppError('User not found. Please register first.', StatusCodes.NOT_FOUND);
  }

  const isNewUser = !user.lastLoginAt;

  // Update login timestamp + FCM token
  await prisma.user.update({
    where: { id: user.id },
    data:  { lastLoginAt: new Date(), ...(fcmToken && { fcmToken }) },
  });

  const tokens = await generateTokens(user.id, user.role, user.societyId);

  return {
    accessToken:  tokens.accessToken,
    refreshToken: tokens.refreshToken,
    isNewUser,
    user: {
      id:        user.id,
      phone:     user.phone,
      name:      user.name,
      role:      user.role,
      societyId: user.societyId,
      resident:  user.resident,
      guard:     user.guard,
    },
  };
}

// ── JWT ──────────────────────────────────────────────────────────

async function generateTokens(
  userId: string,
  role: UserRole,
  societyId: string | null
): Promise<{ accessToken: string; refreshToken: string }> {
  const payload = { userId, role, societyId };

  const accessToken = jwt.sign(payload, env.jwt.secret, {
    expiresIn: env.jwt.accessExpiresIn as any,
  });

  const refreshToken = uuidv4();
  const ttl = 30 * 24 * 60 * 60; // 30 days in seconds
  await redis.setex(RedisKeys.refreshToken(userId), ttl, refreshToken);

  return { accessToken, refreshToken };
}

export async function refreshAccessToken(
  refreshToken: string
): Promise<{ accessToken: string; refreshToken: string }> {
  // We need to find the userId linked to this refresh token
  // In production, store a reverse index. For MVP, embed userId in refresh token.
  // Simple approach: scan (for MVP only; replace with a lookup table in production)
  throw new AppError(
    'Refresh token lookup not yet implemented. See auth.service.ts comment.',
    StatusCodes.NOT_IMPLEMENTED
  );
}

/**
 * Proper refresh implementation:
 * Store refresh tokens as: refresh:{userId} -> token  (we do this above)
 * The client must also send their userId or encode it in the refresh token (e.g., signed JWT).
 * Here we use a signed refresh token for MVP simplicity:
 */
export async function refreshAccessTokenV2(
  rawRefreshToken: string
): Promise<{ accessToken: string; refreshToken: string }> {
  let payload: { userId: string; role: UserRole; societyId: string | null };

  try {
    payload = jwt.verify(rawRefreshToken, env.jwt.secret + '_refresh') as any;
  } catch {
    throw new AppError('Invalid or expired refresh token', StatusCodes.UNAUTHORIZED);
  }

  const stored = await redis.get(RedisKeys.refreshToken(payload.userId));
  if (!stored || stored !== rawRefreshToken) {
    throw new AppError('Refresh token revoked or not found', StatusCodes.UNAUTHORIZED);
  }

  // Rotate: delete old, issue new
  await redis.del(RedisKeys.refreshToken(payload.userId));
  return generateTokens(payload.userId, payload.role, payload.societyId);
}

export async function logout(userId: string): Promise<void> {
  await redis.del(RedisKeys.refreshToken(userId));
}

export async function getMe(userId: string): Promise<object> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      resident: {
        include: {
          flat:  { include: { block: true } },
          society: { select: { id: true, name: true, address: true } },
        },
      },
      guard: {
        include: {
          gate:    { select: { id: true, name: true, type: true } },
          society: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!user) throw new AppError('User not found', StatusCodes.NOT_FOUND);
  return user;
}
