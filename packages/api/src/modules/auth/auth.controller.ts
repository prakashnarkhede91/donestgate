import { Request, Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import * as authService from './auth.service';
import { sendOtpSchema, verifyOtpSchema, refreshTokenSchema } from './auth.dto';
import { success, created } from '../../utils/response';
import { AppError } from '../../middleware/error.middleware';
import { AuthRequest } from '../../types';
import { StatusCodes } from 'http-status-codes';

export async function sendOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const dto = sendOtpSchema.parse(req.body);
    const result = await authService.sendOtp(dto.phone, dto.role as UserRole);
    success(res, result, 'OTP sent successfully');
  } catch (err) {
    next(err);
  }
}

export async function verifyOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const dto = verifyOtpSchema.parse(req.body);
    const result = await authService.verifyOtp(dto.phone, dto.otp, dto.fcmToken);
    success(res, result, result.isNewUser ? 'Welcome to NestGate!' : 'Login successful');
  } catch (err) {
    next(err);
  }
}

export async function refreshToken(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const dto = refreshTokenSchema.parse(req.body);
    const result = await authService.refreshAccessTokenV2(dto.refreshToken);
    success(res, result, 'Tokens refreshed');
  } catch (err) {
    next(err);
  }
}

export async function logout(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw new AppError('Not authenticated', StatusCodes.UNAUTHORIZED);
    await authService.logout(req.user.id);
    success(res, null, 'Logged out successfully');
  } catch (err) {
    next(err);
  }
}

export async function getMe(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw new AppError('Not authenticated', StatusCodes.UNAUTHORIZED);
    const user = await authService.getMe(req.user.id);
    success(res, user, 'Profile fetched');
  } catch (err) {
    next(err);
  }
}
