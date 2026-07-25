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

// GET / - List residents in society (SOCIETY_ADMIN)
router.get(
  '/',
  authMiddleware,
  authorize([UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { page = '1', limit = '10' } = req.query;
      const pageNum = Math.max(1, parseInt(page as string) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit as string) || 10));
      const skip = (pageNum - 1) * limitNum;

      const [residents, total] = await Promise.all([
        prisma.resident.findMany({
          skip,
          take: limitNum,
          include: {
            user: true,
            flat: {
              include: {
                block: true,
              },
            },
          },
        }),
        prisma.resident.count(),
      ]);

      res.json(
        success('Residents retrieved successfully', {
          data: residents,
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

// GET /me - Get my resident profile (RESIDENT)
router.get(
  '/me',
  authMiddleware,
  authorize([UserRole.RESIDENT]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const resident = await prisma.resident.findUnique({
        where: { userId: req.user!.id },
        include: {
          user: true,
          flat: {
            include: {
              block: {
                include: {
                  society: true,
                },
              },
            },
          },
        },
      });

      if (!resident) {
        throw new AppError('Resident profile not found', StatusCodes.NOT_FOUND);
      }

      res.json(success('Resident profile retrieved', resident));
    } catch (err) {
      next(err);
    }
  }
);

// PUT /me - Update my profile name (RESIDENT)
router.put(
  '/me',
  authMiddleware,
  authorize([UserRole.RESIDENT]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { name } = req.body;

      if (!name || typeof name !== 'string') {
        throw new AppError('Invalid name provided', StatusCodes.BAD_REQUEST);
      }

      const user = await prisma.user.update({
        where: { id: req.user!.id },
        data: { name },
      });

      res.json(success('Profile updated successfully', user));
    } catch (err) {
      next(err);
    }
  }
);

// POST /register - Register as resident (authenticated user)
router.post(
  '/register',
  authMiddleware,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { societyId, blockName, flatNumber, isOwner } = req.body;

      if (!societyId || !blockName || !flatNumber) {
        throw new AppError('Missing required fields: societyId, blockName, flatNumber', StatusCodes.BAD_REQUEST);
      }

      // Find block
      const block = await prisma.block.findFirst({
        where: {
          societyId,
          name: blockName,
        },
      });

      if (!block) {
        throw new AppError('Block not found in this society', StatusCodes.NOT_FOUND);
      }

      // Find or create flat
      let flat = await prisma.flat.findFirst({
        where: {
          blockId: block.id,
          flatNumber,
        },
      });

      if (!flat) {
        flat = await prisma.flat.create({
          data: {
            flatNumber,
            blockId: block.id,
            floors: 1,
          },
        });
      }

      // Create resident record
      const resident = await prisma.resident.create({
        data: {
          userId: req.user!.id,
          flatId: flat.id,
          isOwner: isOwner || false,
          approvalStatus: 'PENDING',
        },
        include: {
          user: true,
          flat: {
            include: {
              block: true,
            },
          },
        },
      });

      res.status(StatusCodes.CREATED).json(created('Resident registration successful', resident));
    } catch (err) {
      next(err);
    }
  }
);

// PUT /:residentId/approve - Approve resident (SOCIETY_ADMIN)
router.put(
  '/:residentId/approve',
  authMiddleware,
  authorize([UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { residentId } = req.params;

      const resident = await prisma.resident.update({
        where: { id: residentId },
        data: { approvalStatus: 'APPROVED' },
        include: {
          user: true,
          flat: true,
        },
      });

      res.json(success('Resident approved successfully', resident));
    } catch (err) {
      next(err);
    }
  }
);

// PUT /:residentId/reject - Reject resident (SOCIETY_ADMIN)
router.put(
  '/:residentId/reject',
  authMiddleware,
  authorize([UserRole.SOCIETY_ADMIN]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { residentId } = req.params;

      const resident = await prisma.resident.update({
        where: { id: residentId },
        data: { approvalStatus: 'REJECTED' },
        include: {
          user: true,
          flat: true,
        },
      });

      res.json(success('Resident rejected successfully', resident));
    } catch (err) {
      next(err);
    }
  }
);

// GET /me/family - Get family members (RESIDENT)
router.get(
  '/me/family',
  authMiddleware,
  authorize([UserRole.RESIDENT]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const resident = await prisma.resident.findUnique({
        where: { userId: req.user!.id },
      });

      if (!resident) {
        throw new AppError('Resident profile not found', StatusCodes.NOT_FOUND);
      }

      const familyMembers = await prisma.familyMember.findMany({
        where: { residentId: resident.id },
      });

      res.json(success('Family members retrieved', familyMembers));
    } catch (err) {
      next(err);
    }
  }
);

// POST /me/family - Add family member (RESIDENT)
router.post(
  '/me/family',
  authMiddleware,
  authorize([UserRole.RESIDENT]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { name, relation, phone, canApprove } = req.body;

      if (!name || !relation) {
        throw new AppError('Missing required fields: name, relation', StatusCodes.BAD_REQUEST);
      }

      const resident = await prisma.resident.findUnique({
        where: { userId: req.user!.id },
      });

      if (!resident) {
        throw new AppError('Resident profile not found', StatusCodes.NOT_FOUND);
      }

      const familyMember = await prisma.familyMember.create({
        data: {
          name,
          relation,
          phone: phone || null,
          canApprove: canApprove || false,
          residentId: resident.id,
        },
      });

      res.status(StatusCodes.CREATED).json(created('Family member added successfully', familyMember));
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /me/family/:memberId - Remove family member (RESIDENT)
router.delete(
  '/me/family/:memberId',
  authMiddleware,
  authorize([UserRole.RESIDENT]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { memberId } = req.params;

      const resident = await prisma.resident.findUnique({
        where: { userId: req.user!.id },
      });

      if (!resident) {
        throw new AppError('Resident profile not found', StatusCodes.NOT_FOUND);
      }

      const familyMember = await prisma.familyMember.findUnique({
        where: { id: memberId },
      });

      if (!familyMember || familyMember.residentId !== resident.id) {
        throw new AppError('Family member not found', StatusCodes.NOT_FOUND);
      }

      await prisma.familyMember.delete({
        where: { id: memberId },
      });

      res.json(success('Family member removed successfully', null));
    } catch (err) {
      next(err);
    }
  }
);

// GET /me/staff - Get domestic staff (RESIDENT)
router.get(
  '/me/staff',
  authMiddleware,
  authorize([UserRole.RESIDENT]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const resident = await prisma.resident.findUnique({
        where: { userId: req.user!.id },
      });

      if (!resident) {
        throw new AppError('Resident profile not found', StatusCodes.NOT_FOUND);
      }

      const staff = await prisma.domesticStaff.findMany({
        where: { residentId: resident.id },
      });

      res.json(success('Domestic staff retrieved', staff));
    } catch (err) {
      next(err);
    }
  }
);

// POST /me/staff - Add domestic staff (RESIDENT)
router.post(
  '/me/staff',
  authMiddleware,
  authorize([UserRole.RESIDENT]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { name, role, phone } = req.body;

      if (!name || !role) {
        throw new AppError('Missing required fields: name, role', StatusCodes.BAD_REQUEST);
      }

      const resident = await prisma.resident.findUnique({
        where: { userId: req.user!.id },
      });

      if (!resident) {
        throw new AppError('Resident profile not found', StatusCodes.NOT_FOUND);
      }

      const staff = await prisma.domesticStaff.create({
        data: {
          name,
          role,
          phone: phone || null,
          residentId: resident.id,
        },
      });

      res.status(StatusCodes.CREATED).json(created('Domestic staff added successfully', staff));
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /me/staff/:staffId - Remove domestic staff (RESIDENT)
router.delete(
  '/me/staff/:staffId',
  authMiddleware,
  authorize([UserRole.RESIDENT]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { staffId } = req.params;

      const resident = await prisma.resident.findUnique({
        where: { userId: req.user!.id },
      });

      if (!resident) {
        throw new AppError('Resident profile not found', StatusCodes.NOT_FOUND);
      }

      const staff = await prisma.domesticStaff.findUnique({
        where: { id: staffId },
      });

      if (!staff || staff.residentId !== resident.id) {
        throw new AppError('Domestic staff not found', StatusCodes.NOT_FOUND);
      }

      await prisma.domesticStaff.delete({
        where: { id: staffId },
      });

      res.json(success('Domestic staff removed successfully', null));
    } catch (err) {
      next(err);
    }
  }
);

// POST /me/vehicles - Add vehicle (RESIDENT)
router.post(
  '/me/vehicles',
  authMiddleware,
  authorize([UserRole.RESIDENT]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { vehicleNo, type, brand, color } = req.body;

      if (!vehicleNo || !type) {
        throw new AppError('Missing required fields: vehicleNo, type', StatusCodes.BAD_REQUEST);
      }

      const resident = await prisma.resident.findUnique({
        where: { userId: req.user!.id },
      });

      if (!resident) {
        throw new AppError('Resident profile not found', StatusCodes.NOT_FOUND);
      }

      const vehicle = await prisma.vehicle.create({
        data: {
          vehicleNo,
          type,
          brand: brand || null,
          color: color || null,
          residentId: resident.id,
        },
      });

      res.status(StatusCodes.CREATED).json(created('Vehicle added successfully', vehicle));
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /me/vehicles/:vehicleId - Remove vehicle (RESIDENT)
router.delete(
  '/me/vehicles/:vehicleId',
  authMiddleware,
  authorize([UserRole.RESIDENT]),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { vehicleId } = req.params;

      const resident = await prisma.resident.findUnique({
        where: { userId: req.user!.id },
      });

      if (!resident) {
        throw new AppError('Resident profile not found', StatusCodes.NOT_FOUND);
      }

      const vehicle = await prisma.vehicle.findUnique({
        where: { id: vehicleId },
      });

      if (!vehicle || vehicle.residentId !== resident.id) {
        throw new AppError('Vehicle not found', StatusCodes.NOT_FOUND);
      }

      await prisma.vehicle.delete({
        where: { id: vehicleId },
      });

      res.json(success('Vehicle removed successfully', null));
    } catch (err) {
      next(err);
    }
  }
);

export default router;
