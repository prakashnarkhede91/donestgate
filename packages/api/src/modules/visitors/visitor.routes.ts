import { Router, Request, Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import * as svc from './visitor.service';
import { authMiddleware } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { success, paginated } from '../../utils/response';
import { AuthRequest } from '../../types';
import { AppError } from '../../middleware/error.middleware';
import { StatusCodes } from 'http-status-codes';

const router = Router();
router.use(authMiddleware);

// ── Guard routes ─────────────────────────────────────────────────

/**
 * POST /visitors/entry
 * Guard creates a new visitor entry (triggers resident notification)
 */
router.post('/entry', authorize(UserRole.GUARD), async (req: AuthRequest, res, next) => {
  try {
    if (!req.user) throw new AppError('Not authenticated', StatusCodes.UNAUTHORIZED);
    const guard = await import('../../config/database').then(m =>
      m.prisma.guard.findUnique({ where: { userId: req.user!.id } })
    );
    if (!guard) throw new AppError('Guard profile not found', StatusCodes.NOT_FOUND);

    const result = await svc.createVisitorEntry({
      ...req.body,
      societyId: req.user.societyId!,
      guardId:   guard.id,
      gateId:    guard.gateId || req.body.gateId,
    });
    success(res, result, 'Visitor entry created. Resident notified.', StatusCodes.CREATED);
  } catch (err) { next(err); }
});

/**
 * POST /visitors/pre-approval/use
 * Guard uses a pre-approval OTP to fast-track visitor
 */
router.post('/pre-approval/use', authorize(UserRole.GUARD), async (req: AuthRequest, res, next) => {
  try {
    if (!req.user) throw new AppError('Not authenticated', StatusCodes.UNAUTHORIZED);
    const guard = await import('../../config/database').then(m =>
      m.prisma.guard.findUnique({ where: { userId: req.user!.id } })
    );
    if (!guard) throw new AppError('Guard profile not found', StatusCodes.NOT_FOUND);

    const result = await svc.usePreApprovalOtp(req.user.societyId!, req.body.otp, guard.id);
    success(res, result, 'Pre-approved visitor checked in');
  } catch (err) { next(err); }
});

/**
 * PUT /visitors/:logId/check-in
 * Guard marks visitor as checked in using OTP
 */
router.put('/:logId/check-in', authorize(UserRole.GUARD), async (req: AuthRequest, res, next) => {
  try {
    if (!req.user) throw new AppError('Not authenticated', StatusCodes.UNAUTHORIZED);
    const guard = await import('../../config/database').then(m =>
      m.prisma.guard.findUnique({ where: { userId: req.user!.id } })
    );
    const result = await svc.checkIn(req.params.logId, guard!.id, req.body.otp);
    success(res, result, 'Visitor checked in');
  } catch (err) { next(err); }
});

/**
 * PUT /visitors/:logId/check-out
 * Guard marks visitor as checked out
 */
router.put('/:logId/check-out', authorize(UserRole.GUARD), async (req: AuthRequest, res, next) => {
  try {
    if (!req.user) throw new AppError('Not authenticated', StatusCodes.UNAUTHORIZED);
    const guard = await import('../../config/database').then(m =>
      m.prisma.guard.findUnique({ where: { userId: req.user!.id } })
    );
    const result = await svc.checkOut(req.params.logId, guard!.id);
    success(res, result, 'Visitor checked out');
  } catch (err) { next(err); }
});

/**
 * GET /visitors/entry-log?gateId=&page=&limit=
 * Guard views today's entry log
 */
router.get('/entry-log', authorize(UserRole.GUARD, UserRole.SOCIETY_ADMIN), async (req: AuthRequest, res, next) => {
  try {
    const gateId = req.query.gateId as string;
    if (!gateId) throw new AppError('gateId is required', StatusCodes.BAD_REQUEST);
    const page   = parseInt(req.query.page  as string || '1', 10);
    const limit  = parseInt(req.query.limit as string || '20', 10);
    const result = await svc.getEntryLog(gateId, page, limit);
    paginated(res, result.logs, result.total, result.page, result.limit);
  } catch (err) { next(err); }
});

// ── Resident routes ───────────────────────────────────────────────

/**
 * GET /visitors/pending
 * Resident gets pending visitor requests
 */
router.get('/pending', authorize(UserRole.RESIDENT), async (req: AuthRequest, res, next) => {
  try {
    if (!req.user) throw new AppError('Not authenticated', StatusCodes.UNAUTHORIZED);
    const resident = await import('../../config/database').then(m =>
      m.prisma.resident.findUnique({ where: { userId: req.user!.id } })
    );
    if (!resident) throw new AppError('Resident profile not found', StatusCodes.NOT_FOUND);
    const result = await svc.getPendingVisitors(resident.id);
    success(res, result);
  } catch (err) { next(err); }
});

/**
 * GET /visitors/history
 * Resident views full visitor history
 */
router.get('/history', authorize(UserRole.RESIDENT), async (req: AuthRequest, res, next) => {
  try {
    if (!req.user) throw new AppError('Not authenticated', StatusCodes.UNAUTHORIZED);
    const resident = await import('../../config/database').then(m =>
      m.prisma.resident.findUnique({ where: { userId: req.user!.id } })
    );
    if (!resident) throw new AppError('Resident profile not found', StatusCodes.NOT_FOUND);
    const page   = parseInt(req.query.page  as string || '1', 10);
    const limit  = parseInt(req.query.limit as string || '20', 10);
    const result = await svc.getResidentVisitorHistory(resident.id, page, limit);
    paginated(res, result.logs, result.total, result.page, result.limit);
  } catch (err) { next(err); }
});

/**
 * PUT /visitors/:logId/respond
 * Resident approves or denies a visitor
 */
router.put('/:logId/respond', authorize(UserRole.RESIDENT), async (req: AuthRequest, res, next) => {
  try {
    if (!req.user) throw new AppError('Not authenticated', StatusCodes.UNAUTHORIZED);
    const { action, reason } = req.body;
    if (!['approve', 'deny'].includes(action)) {
      throw new AppError('action must be "approve" or "deny"', StatusCodes.BAD_REQUEST);
    }
    const resident = await import('../../config/database').then(m =>
      m.prisma.resident.findUnique({ where: { userId: req.user!.id } })
    );
    if (!resident) throw new AppError('Resident profile not found', StatusCodes.NOT_FOUND);
    const result = await svc.respondToVisitor(req.params.logId, resident.id, action, reason);
    success(res, result, `Visitor ${action}d`);
  } catch (err) { next(err); }
});

/**
 * POST /visitors/pre-approvals
 * Resident creates a pre-approval OTP for expected guest
 */
router.post('/pre-approvals', authorize(UserRole.RESIDENT), async (req: AuthRequest, res, next) => {
  try {
    if (!req.user) throw new AppError('Not authenticated', StatusCodes.UNAUTHORIZED);
    const resident = await import('../../config/database').then(m =>
      m.prisma.resident.findUnique({ where: { userId: req.user!.id } })
    );
    if (!resident) throw new AppError('Resident profile not found', StatusCodes.NOT_FOUND);

    const validUntil = new Date(req.body.validUntil || Date.now() + 24 * 60 * 60 * 1000);
    const result = await svc.createPreApproval({ ...req.body, residentId: resident.id, validUntil });
    success(res, result, 'Pre-approval created. Share the OTP with your guest.', StatusCodes.CREATED);
  } catch (err) { next(err); }
});

export default router;
