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

// POST / - Raise ticket (RESIDENT)
router.post(
  '/',
  authMiddleware,
  authorize([UserRole.RESIDENT]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { category, title, description, priority } = req.body;

      if (!category || !title || !description) {
        throw new AppError(
          'Missing required fields: category, title, description',
          StatusCodes.BAD_REQUEST
        );
      }

      const resident = await prisma.resident.findUnique({
        where: { userId: req.user!.id },
      });

      if (!resident) {
        throw new AppError('Resident profile not found', StatusCodes.NOT_FOUND);
      }

      const ticket = await prisma.ticket.create({
        data: {
          residentId: resident.id,
          category,
          title,
          description,
          priority: priority || 'NORMAL',
          status: 'OPEN',
          isDeleted: false,
        },
        include: {
          resident: {
            include: {
              user: true,
              flat: true,
            },
          },
        },
      });

      res.status(StatusCodes.CREATED).json(created('Ticket created successfully', ticket));
    } catch (err) {
      next(err);
    }
  }
);

// GET / - List tickets
router.get(
  '/',
  authMiddleware,
  authorize([UserRole.RESIDENT, UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { page = '1', limit = '10' } = req.query;
      const pageNum = Math.max(1, parseInt(page as string) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit as string) || 10));
      const skip = (pageNum - 1) * limitNum;

      let whereClause: any = { isDeleted: false };

      // RESIDENT sees only own tickets
      if (req.user!.role === UserRole.RESIDENT) {
        const resident = await prisma.resident.findUnique({
          where: { userId: req.user!.id },
        });

        if (!resident) {
          throw new AppError('Resident profile not found', StatusCodes.NOT_FOUND);
        }

        whereClause.residentId = resident.id;
      }
      // SOCIETY_ADMIN sees all tickets in their society (handled via query if needed)

      const [tickets, total] = await Promise.all([
        prisma.ticket.findMany({
          where: whereClause,
          skip,
          take: limitNum,
          include: {
            resident: {
              include: {
                user: true,
                flat: {
                  include: {
                    block: true,
                  },
                },
              },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
        }),
        prisma.ticket.count({ where: whereClause }),
      ]);

      res.json(
        success('Tickets retrieved successfully', {
          data: tickets,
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

// GET /:ticketId - Get ticket detail
router.get(
  '/:ticketId',
  authMiddleware,
  authorize([UserRole.RESIDENT, UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { ticketId } = req.params;

      const ticket = await prisma.ticket.findUnique({
        where: { id: ticketId },
        include: {
          resident: {
            include: {
              user: true,
              flat: {
                include: {
                  block: true,
                },
              },
            },
          },
        },
      });

      if (!ticket) {
        throw new AppError('Ticket not found', StatusCodes.NOT_FOUND);
      }

      // Check authorization: RESIDENT can only view their own
      if (req.user!.role === UserRole.RESIDENT) {
        const resident = await prisma.resident.findUnique({
          where: { userId: req.user!.id },
        });

        if (!resident || ticket.residentId !== resident.id) {
          throw new AppError('Access denied to this ticket', StatusCodes.FORBIDDEN);
        }
      }

      res.json(success('Ticket retrieved successfully', ticket));
    } catch (err) {
      next(err);
    }
  }
);

// PUT /:ticketId/status - Update status (SOCIETY_ADMIN)
router.put(
  '/:ticketId/status',
  authMiddleware,
  authorize([UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { ticketId } = req.params;
      const { status } = req.body;

      if (!status || !['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(status)) {
        throw new AppError(
          'Invalid status. Must be one of: OPEN, IN_PROGRESS, RESOLVED, CLOSED',
          StatusCodes.BAD_REQUEST
        );
      }

      const ticket = await prisma.ticket.update({
        where: { id: ticketId },
        data: { status },
        include: {
          resident: {
            include: {
              user: true,
              flat: true,
            },
          },
        },
      });

      res.json(success('Ticket status updated successfully', ticket));
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /:ticketId - Cancel ticket, soft delete (RESIDENT own ticket only if OPEN)
router.delete(
  '/:ticketId',
  authMiddleware,
  authorize([UserRole.RESIDENT]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { ticketId } = req.params;

      const ticket = await prisma.ticket.findUnique({
        where: { id: ticketId },
      });

      if (!ticket) {
        throw new AppError('Ticket not found', StatusCodes.NOT_FOUND);
      }

      const resident = await prisma.resident.findUnique({
        where: { userId: req.user!.id },
      });

      if (!resident || ticket.residentId !== resident.id) {
        throw new AppError('Can only delete your own tickets', StatusCodes.FORBIDDEN);
      }

      if (ticket.status !== 'OPEN') {
        throw new AppError('Can only delete tickets with OPEN status', StatusCodes.BAD_REQUEST);
      }

      const deletedTicket = await prisma.ticket.update({
        where: { id: ticketId },
        data: { isDeleted: true },
      });

      res.json(success('Ticket cancelled successfully', deletedTicket));
    } catch (err) {
      next(err);
    }
  }
);

export default router;
