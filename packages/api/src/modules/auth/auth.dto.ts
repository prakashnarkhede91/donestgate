import { z } from 'zod';

export const sendOtpSchema = z.object({
  phone: z
    .string()
    .min(10)
    .max(15)
    .regex(/^\+?[1-9]\d{9,14}$/, 'Invalid phone number format. Use E.164 format e.g. +919876543210'),
  role: z.enum(['RESIDENT', 'GUARD', 'SOCIETY_ADMIN']).optional().default('RESIDENT'),
});

export const verifyOtpSchema = z.object({
  phone: z.string().min(10).max(15),
  otp:   z.string().length(6, 'OTP must be exactly 6 digits').regex(/^\d+$/, 'OTP must be numeric'),
  fcmToken: z.string().optional(),    // Firebase device token for push
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export const updateFcmTokenSchema = z.object({
  fcmToken: z.string().min(1),
});

export type SendOtpDto    = z.infer<typeof sendOtpSchema>;
export type VerifyOtpDto  = z.infer<typeof verifyOtpSchema>;
export type RefreshTokenDto = z.infer<typeof refreshTokenSchema>;
