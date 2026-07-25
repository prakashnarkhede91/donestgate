import Redis from 'ioredis';
import { env } from './env';

export const redis = new Redis(env.redisUrl, {
  maxRetriesPerRequest: 3,
  lazyConnect: true,
  enableReadyCheck: true,
});

redis.on('connect', () => console.log('✅ Redis connected'));
redis.on('error',   (err) => console.error('❌ Redis error:', err.message));

export async function connectRedis(): Promise<void> {
  await redis.connect();
}

// ── Key helpers ─────────────────────────────────────────────────
export const RedisKeys = {
  otp:          (phone: string)        => `otp:${phone}`,
  otpAttempts:  (phone: string)        => `otp_attempts:${phone}`,
  refreshToken: (userId: string)       => `refresh:${userId}`,
  fcmToken:     (userId: string)       => `fcm:${userId}`,
  guardPreApproval: (gateId: string)   => `pre_approvals:gate:${gateId}`,
};
