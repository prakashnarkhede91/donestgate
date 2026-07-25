import { Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { AuthRequest } from '../types';

/**
 * Role-Based Access Control middleware
 * Usage: authorize(UserRole.SOCIETY_ADMIN, UserRole.SUPER_ADMIN)
 */
export function authorize(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(StatusCodes.UNAUTHORIZED).json({ success: false, message: 'Not authenticated' });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(StatusCodes.FORBIDDEN).json({
        success: false,
        message: `Access denied. Required role(s): ${allowedRoles.join(', ')}`,
      });
      return;
    }

    next();
  };
}

/**
 * Ensure the authenticated user belongs to the society they're operating on.
 * SUPER_ADMIN can bypass this check.
 */
export function requireSameSociety(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.status(StatusCodes.UNAUTHORIZED).json({ success: false, message: 'Not authenticated' });
    return;
  }

  if (req.user.role === UserRole.SUPER_ADMIN) {
    next();
    return;
  }

  const societyIdParam = req.params.societyId || req.body?.societyId;
  if (societyIdParam && societyIdParam !== req.user.societyId) {
    res.status(StatusCodes.FORBIDDEN).json({
      success: false,
      message: 'You do not have access to this society',
    });
    return;
  }

  next();
}
