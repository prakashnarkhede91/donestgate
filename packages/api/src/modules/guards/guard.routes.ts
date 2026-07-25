import { Router, Request, Response, NextFunction } from 'express';
import { authMiddleware } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { UserRole } from '@prisma/client';
import { prisma } from '../../config/database';
import { success, created } from '../../utils/response';
import { AppError } from '../../middleware/error.middleware';
import { AuthRequest } from '../../types';
import { StatusCodes } from 'http-status-codes';

const router = Router();

// POST /register - Register as guard (SOCIETY_ADMIN creates guard profile)
router.post(
  '/register',
  authMiddleware,
  authorize([UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { userId, phone, societyId, gateId, shift } = req.body;

      if (!societyId || !gateId || !shift) {
        throw new AppError('Missing required fields: societyId, gateId, shift', StatusCodes.BAD_REQUEST);
      }

      if (!userId && !phone) {
        throw new AppError('Either userId or phone must be provided', StatusCodes.BAD_REQUEST);
      }

      // Find user
      let user;
      if (userId) {
        user = await prisma.user.findUnique({
          where: { id: userId },
        });
      } else if (phone) {
        user = await prisma.user.findUnique({
          where: { phone },
        });
      }

      if (!user) {
        throw new AppError('User not found', StatusCodes.NOT_FOUND);
      }

      // Verify gate exists
      const gate = await prisma.gate.findUnique({
        where: { id: gateId },
      });

      if (!gate) {
        throw new AppError('Gate not found', StatusCodes.NOT_FOUND);
      }

      // Create guard record
      const guard = await prisma.guard.create({
        data: {
          userId: user.id,
          gateId,
          shift,
          isActive: true,
        },
        include: {
          user: true,
          gate: true,
        },
      });

      res.status(StatusCodes.CREATED).json(created('Guard registered successfully', guard));
    } catch (err) {
      next(err);
    }
  }
);

// GET / - List guards in society (SOCIETY_ADMIN)
router.get(
  '/',
  authMiddleware,
  authorize([UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { societyId, page = '1', limit = '10' } = req.query;

      if (!societyId) {
        throw new AppError('societyId query parameter is required', StatusCodes.BAD_REQUEST);
      }

      const pageNum = Math.max(1, parseInt(page as string) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit as string) || 10));
      const skip = (pageNum - 1) * limitNum;

      const [guards, total] = await Promise.all([
        prisma.guard.findMany({
          where: {
            gate: { societyId: societyId as string },
          },
          skip,
          take: limitNum,
          include: {
            user: true,
            gate: true,
          },
        }),
        prisma.guard.count({
          where: {
            gate: { societyId: societyId as string },
          },
        }),
      ]);

      res.json(
        success('Guards retrieved successfully', {
          data: guards,
          pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            pages: Math.ceil(total / limitNum),
          },
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

// GET /me - Get my guard profile (GUARD)
router.get(
  '/me',
  authMiddleware,
  authorize([UserRole.GUARD]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const guard = await prisma.guard.findUnique({
        where: { userId: req.user!.id },
        include: {
          user: true,
          gate: {
            include: {
              society: true,
            },
          },
        },
      });

      if (!guard) {
        throw new AppError('Guard profile not found', StatusCodes.NOT_FOUND);
      }

      res.json(success('Guard profile retrieved', guard));
    } catch (err) {
      next(err);
    }
  }
);

// PUT /:guardId - Update guard assignment (SOCIETY_ADMIN)
router.put(
  '/:guardId',
  authMiddleware,
  authorize([UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { guardId } = req.params;
      const { gateId, shift, isActive } = req.body;

      const guard = await prisma.guard.update({
        where: { id: guardId },
        data: {
          ...(gateId && { gateId }),
          ...(shift && { shift }),
          ...(isActive !== undefined && { isActive }),
        },
        include: {
          user: true,
          gate: true,
        },
      });

      res.json(success('Guard updated successfully', guard));
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /:guardId - Deactivate guard (SOCIETY_ADMIN)
router.delete(
  '/:guardId',
  authMiddleware,
  authorize([UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { guardId } = req.params;

      const guard = await prisma.guard.update({
        where: { id: guardId },
        data: { isActive: false },
        include: {
          user: true,
          gate: true,
        },
      });

      res.json(success('Guard deactivated successfully', guard));
    } catch (err) {
      next(err);
    }
  }
);

export default router;
