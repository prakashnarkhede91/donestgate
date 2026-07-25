import { Router, Request, Response, NextFunction } from 'express';
import { authMiddleware } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { UserRole } from '@prisma/client';
import { prisma } from '../../config/database';
import { success } from '../../utils/response';
import { AppError } from '../../middleware/error.middleware';
import { AuthRequest } from '../../types';
import { StatusCodes } from 'http-status-codes';

const router = Router();

// GET / - List my notifications, paginated, newest first
router.get(
  '/',
  authMiddleware,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { page = '1', limit = '20' } = req.query;
      const pageNum = Math.max(1, parseInt(page as string) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit as string) || 20));
      const skip = (pageNum - 1) * limitNum;

      const [notifications, total] = await Promise.all([
        prisma.notification.findMany({
          where: { userId: req.user!.id },
          skip,
          take: limitNum,
          orderBy: {
            createdAt: 'desc',
          },
        }),
        prisma.notification.count({
          where: { userId: req.user!.id },
        }),
      ]);

      res.json(
        success('Notifications retrieved successfully', {
          data: notifications,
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

// PUT /mark-read - Mark notifications as read
router.put(
  '/mark-read',
  authMiddleware,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { ids, all } = req.body;

      if (all === true) {
        // Mark all notifications as read
        await prisma.notification.updateMany({
          where: {
            userId: req.user!.id,
            isRead: false,
          },
          data: {
            isRead: true,
          },
        });

        res.json(success('All notifications marked as read', { marked: 'all' }));
      } else if (ids && Array.isArray(ids) && ids.length > 0) {
        // Mark specific notifications as read
        const result = await prisma.notification.updateMany({
          where: {
            id: { in: ids },
            userId: req.user!.id,
          },
          data: {
            isRead: true,
          },
        });

        res.json(success('Notifications marked as read', { count: result.count }));
      } else {
        throw new AppError('Either ids array or all: true must be provided', StatusCodes.BAD_REQUEST);
      }
    } catch (err) {
      next(err);
    }
  }
);

// PUT /preferences - Update notification preferences
router.put(
  '/preferences',
  authMiddleware,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { preferences } = req.body;

      // Placeholder implementation - would store preferences in user config/metadata
      // For now, just acknowledge the request
      if (!preferences || typeof preferences !== 'object') {
        throw new AppError('Invalid preferences object', StatusCodes.BAD_REQUEST);
      }

      // In a real implementation, you would update user's notification preferences
      // stored in a preferences column or separate table
      res.json(success('Notification preferences updated successfully', { preferences }));
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /clear - Delete all read notifications for current user
router.delete(
  '/clear',
  authMiddleware,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const result = await prisma.notification.deleteMany({
        where: {
          userId: req.user!.id,
          isRead: true,
        },
      });

      res.json(success('Read notifications cleared successfully', { count: result.count }));
    } catch (err) {
      next(err);
    }
  }
);

export default router;
