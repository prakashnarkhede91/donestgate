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

// GET / - List notices for my society
router.get(
  '/',
  authMiddleware,
  authorize([UserRole.RESIDENT, UserRole.SOCIETY_ADMIN, UserRole.GUARD]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { type, page = '1', limit = '10' } = req.query;
      const pageNum = Math.max(1, parseInt(page as string) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit as string) || 10));
      const skip = (pageNum - 1) * limitNum;

      // Determine user's society
      let societyId: string | null = null;

      if (req.user!.role === UserRole.RESIDENT) {
        const resident = await prisma.resident.findUnique({
          where: { userId: req.user!.id },
          include: {
            flat: {
              include: {
                block: true,
              },
            },
          },
        });
        societyId = resident?.flat.block.societyId || null;
      } else if (req.user!.role === UserRole.GUARD) {
        const guard = await prisma.guard.findUnique({
          where: { userId: req.user!.id },
          include: {
            gate: true,
          },
        });
        societyId = guard?.gate.societyId || null;
      } else if (req.user!.role === UserRole.SOCIETY_ADMIN) {
        // Admin can specify societyId in query or get all
        societyId = (req.query.societyId as string) || null;
      }

      if (!societyId) {
        throw new AppError('Cannot determine society for notices', StatusCodes.FORBIDDEN);
      }

      const whereClause: any = {
        societyId,
        isDeleted: false,
      };

      if (type && ['GENERAL', 'MAINTENANCE', 'EMERGENCY', 'RULE', 'EVENT'].includes(type as string)) {
        whereClause.type = type;
      }

      const [notices, total] = await Promise.all([
        prisma.notice.findMany({
          where: whereClause,
          skip,
          take: limitNum,
          orderBy: {
            createdAt: 'desc',
          },
        }),
        prisma.notice.count({ where: whereClause }),
      ]);

      res.json(
        success('Notices retrieved successfully', {
          data: notices,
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

// POST / - Create notice (SOCIETY_ADMIN)
router.post(
  '/',
  authMiddleware,
  authorize([UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { societyId, title, body, type, isPinned, expiresAt } = req.body;

      if (!societyId || !title || !body || !type) {
        throw new AppError(
          'Missing required fields: societyId, title, body, type',
          StatusCodes.BAD_REQUEST
        );
      }

      if (!['GENERAL', 'MAINTENANCE', 'EMERGENCY', 'RULE', 'EVENT'].includes(type)) {
        throw new AppError(
          'Invalid type. Must be one of: GENERAL, MAINTENANCE, EMERGENCY, RULE, EVENT',
          StatusCodes.BAD_REQUEST
        );
      }

      const notice = await prisma.notice.create({
        data: {
          societyId,
          title,
          body,
          type,
          isPinned: isPinned || false,
          expiresAt: expiresAt ? new Date(expiresAt) : null,
          isDeleted: false,
        },
      });

      res.status(StatusCodes.CREATED).json(created('Notice created successfully', notice));
    } catch (err) {
      next(err);
    }
  }
);

// PUT /:noticeId - Update notice (SOCIETY_ADMIN)
router.put(
  '/:noticeId',
  authMiddleware,
  authorize([UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { noticeId } = req.params;
      const { title, body, type, isPinned, expiresAt } = req.body;

      const notice = await prisma.notice.update({
        where: { id: noticeId },
        data: {
          ...(title && { title }),
          ...(body && { body }),
          ...(type && { type }),
          ...(isPinned !== undefined && { isPinned }),
          ...(expiresAt && { expiresAt: new Date(expiresAt) }),
        },
      });

      res.json(success('Notice updated successfully', notice));
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /:noticeId - Delete notice soft-delete (SOCIETY_ADMIN)
router.delete(
  '/:noticeId',
  authMiddleware,
  authorize([UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { noticeId } = req.params;

      const notice = await prisma.notice.update({
        where: { id: noticeId },
        data: { isDeleted: true },
      });

      res.json(success('Notice deleted successfully', notice));
    } catch (err) {
      next(err);
    }
  }
);

export default router;
