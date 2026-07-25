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

// POST / - Create society (SUPER_ADMIN only)
router.post(
  '/',
  authMiddleware,
  authorize([UserRole.SUPER_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { name, address, city, state, pincode, contactEmail, contactPhone } = req.body;

      if (!name || !address || !city || !state || !pincode) {
        throw new AppError('Missing required fields', StatusCodes.BAD_REQUEST);
      }

      const society = await prisma.society.create({
        data: {
          name,
          address,
          city,
          state,
          pincode,
          contactEmail: contactEmail || null,
          contactPhone: contactPhone || null,
        },
      });

      res.status(StatusCodes.CREATED).json(created('Society created successfully', society));
    } catch (err) {
      next(err);
    }
  }
);

// GET /:societyId - Get society details (any authenticated user in that society)
router.get(
  '/:societyId',
  authMiddleware,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { societyId } = req.params;

      const society = await prisma.society.findUnique({
        where: { id: societyId },
        include: {
          blocks: true,
          gates: true,
        },
      });

      if (!society) {
        throw new AppError('Society not found', StatusCodes.NOT_FOUND);
      }

      res.json(success('Society details retrieved', society));
    } catch (err) {
      next(err);
    }
  }
);

// PUT /:societyId - Update society config (SOCIETY_ADMIN, SUPER_ADMIN)
router.put(
  '/:societyId',
  authMiddleware,
  authorize([UserRole.SOCIETY_ADMIN, UserRole.SUPER_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { societyId } = req.params;
      const { name, address, city, state, pincode, contactEmail, contactPhone } = req.body;

      const society = await prisma.society.update({
        where: { id: societyId },
        data: {
          ...(name && { name }),
          ...(address && { address }),
          ...(city && { city }),
          ...(state && { state }),
          ...(pincode && { pincode }),
          ...(contactEmail && { contactEmail }),
          ...(contactPhone && { contactPhone }),
        },
      });

      res.json(success('Society updated successfully', society));
    } catch (err) {
      next(err);
    }
  }
);

// POST /:societyId/blocks - Add a block (SOCIETY_ADMIN)
router.post(
  '/:societyId/blocks',
  authMiddleware,
  authorize([UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { societyId } = req.params;
      const { name, floors } = req.body;

      if (!name || !floors) {
        throw new AppError('Missing required fields: name, floors', StatusCodes.BAD_REQUEST);
      }

      const block = await prisma.block.create({
        data: {
          name,
          floors,
          societyId,
        },
      });

      res.status(StatusCodes.CREATED).json(created('Block created successfully', block));
    } catch (err) {
      next(err);
    }
  }
);

// GET /:societyId/blocks - List blocks with flats count
router.get(
  '/:societyId/blocks',
  authMiddleware,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { societyId } = req.params;

      const blocks = await prisma.block.findMany({
        where: { societyId },
        include: {
          _count: {
            select: { flats: true },
          },
        },
      });

      const blocksWithCount = blocks.map((block) => ({
        ...block,
        flatsCount: block._count.flats,
      }));

      res.json(success('Blocks retrieved successfully', blocksWithCount));
    } catch (err) {
      next(err);
    }
  }
);

// POST /:societyId/blocks/:blockId/flats - Add flats (SOCIETY_ADMIN)
router.post(
  '/:societyId/blocks/:blockId/flats',
  authMiddleware,
  authorize([UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { societyId, blockId } = req.params;
      const { flatNumbers, floors } = req.body;

      if (!flatNumbers || !Array.isArray(flatNumbers) || flatNumbers.length === 0) {
        throw new AppError('flatNumbers must be a non-empty array', StatusCodes.BAD_REQUEST);
      }

      const flats = await prisma.flat.createMany({
        data: flatNumbers.map((flatNumber: string) => ({
          flatNumber,
          blockId,
          floors: floors || 1,
        })),
        skipDuplicates: true,
      });

      res.status(StatusCodes.CREATED).json(created('Flats created successfully', { count: flats.count }));
    } catch (err) {
      next(err);
    }
  }
);

// GET /:societyId/blocks/:blockId/flats - List flats
router.get(
  '/:societyId/blocks/:blockId/flats',
  authMiddleware,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { blockId } = req.params;

      const flats = await prisma.flat.findMany({
        where: { blockId },
      });

      res.json(success('Flats retrieved successfully', flats));
    } catch (err) {
      next(err);
    }
  }
);

// POST /:societyId/gates - Add a gate (SOCIETY_ADMIN)
router.post(
  '/:societyId/gates',
  authMiddleware,
  authorize([UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { societyId } = req.params;
      const { name, type } = req.body;

      if (!name || !type || !['MAIN', 'EXIT', 'SERVICE'].includes(type)) {
        throw new AppError('Missing or invalid fields: name, type (MAIN|EXIT|SERVICE)', StatusCodes.BAD_REQUEST);
      }

      const gate = await prisma.gate.create({
        data: {
          name,
          type,
          societyId,
        },
      });

      res.status(StatusCodes.CREATED).json(created('Gate created successfully', gate));
    } catch (err) {
      next(err);
    }
  }
);

// GET /:societyId/gates - List gates
router.get(
  '/:societyId/gates',
  authMiddleware,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { societyId } = req.params;

      const gates = await prisma.gate.findMany({
        where: { societyId },
      });

      res.json(success('Gates retrieved successfully', gates));
    } catch (err) {
      next(err);
    }
  }
);

// GET /:societyId/stats - Dashboard stats (SOCIETY_ADMIN)
router.get(
  '/:societyId/stats',
  authMiddleware,
  authorize([UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { societyId } = req.params;

      const [totalResidents, totalGuards, openTickets] = await Promise.all([
        prisma.resident.count({
          where: {
            flat: { block: { societyId } },
            approvalStatus: 'APPROVED',
          },
        }),
        prisma.guard.count({
          where: {
            gate: { societyId },
            isActive: true,
          },
        }),
        prisma.ticket.count({
          where: {
            resident: { flat: { block: { societyId } } },
            status: 'OPEN',
          },
        }),
      ]);

      const stats = {
        totalResidents,
        totalGuards,
        openTickets,
        visitorsToday: 0, // Placeholder - would need visitor tracking
      };

      res.json(success('Dashboard stats retrieved', stats));
    } catch (err) {
      next(err);
    }
  }
);

export default router;
