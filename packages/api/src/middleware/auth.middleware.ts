import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { StatusCodes } from 'http-status-codes';
import { env } from '../config/env';
import { prisma } from '../config/database';
import { AuthRequest } from '../types';

interface JwtPayload {
  userId: string;
  role: string;
  societyId: string | null;
  phone: string;
}

export async function authMiddleware(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(StatusCodes.UNAUTHORIZED).json({
        success: false,
        message: 'Authorization token missing or malformed',
      });
      return;
    }

    const token = authHeader.split(' ')[1];
    const payload = jwt.verify(token, env.jwt.secret) as JwtPayload;

    // Verify user still exists and is active
    const user = await prisma.user.findFirst({
      where: { id: payload.userId, isActive: true, deletedAt: null },
      select: { id: true, role: true, societyId: true, phone: true },
    });

    if (!user) {
      res.status(StatusCodes.UNAUTHORIZED).json({
        success: false,
        message: 'User not found or deactivated',
      });
      return;
    }

    req.user = {
      id: user.id,
      role: user.role,
      societyId: user.societyId,
      phone: user.phone,
    };

    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      res.status(StatusCodes.UNAUTHORIZED).json({ success: false, message: 'Token expired' });
    } else if (err instanceof jwt.JsonWebTokenError) {
      res.status(StatusCodes.UNAUTHORIZED).json({ success: false, message: 'Invalid token' });
    } else {
      next(err);
    }
  }
}
