import { VisitorStatus, VisitorPurpose } from '@prisma/client';
import { prisma } from '../../config/database';
import { redis, RedisKeys } from '../../config/redis';
import { AppError } from '../../middleware/error.middleware';
import { StatusCodes } from 'http-status-codes';
import { logger } from '../../config/logger';

function generateVisitorOtp(): string {
  return Math.floor(1000 + Math.random() * 9000).toString(); // 4-digit gate OTP
}

// Guard creates a visitor entry and sends notification to resident
export async function createVisitorEntry(data: {
  societyId: string;
  gateId:    string;
  guardId:   string;
  name:      string;
  phone?:    string;
  purpose:   VisitorPurpose;
  vehicleNo?: string;
  flatNumber: string;
  blockName:  string;
}) {
  // Find resident by flat
  const flat = await prisma.flat.findFirst({
    where: {
      flatNumber: data.flatNumber,
      block: { name: data.blockName, societyId: data.societyId },
    },
    include: { residents: { where: { isApproved: true }, include: { user: true } } },
  });

  if (!flat || flat.residents.length === 0) {
    throw new AppError('Flat not found or no approved residents', StatusCodes.NOT_FOUND);
  }

  const resident = flat.residents[0];

  // Create visitor record
  const visitor = await prisma.visitor.create({
    data: {
      societyId: data.societyId,
      gateId:    data.gateId,
      name:      data.name,
      phone:     data.phone,
      purpose:   data.purpose,
      vehicleNo: data.vehicleNo,
    },
  });

  // Create visitor log with OTP
  const otp          = generateVisitorOtp();
  const otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

  const log = await prisma.visitorLog.create({
    data: {
      visitorId:   visitor.id,
      residentId:  resident.id,
      guardId:     data.guardId,
      gateId:      data.gateId,
      otp,
      otpExpiresAt,
      status:      VisitorStatus.PENDING,
    },
  });

  // TODO: trigger push notification to resident (NotificationService)
  logger.info(`🔔 Visitor "${data.name}" waiting at gate – OTP: ${otp} for resident ${resident.user.phone}`);

  return {
    visitor,
    log: { ...log, otp }, // OTP shown on guard screen
    resident: { name: resident.user.name, flat: `${data.blockName}-${data.flatNumber}` },
  };
}

// Resident approves or denies a pending visitor
export async function respondToVisitor(
  logId:      string,
  residentId: string,
  action:     'approve' | 'deny',
  reason?:    string
) {
  const log = await prisma.visitorLog.findUnique({
    where: { id: logId },
    include: { visitor: true },
  });

  if (!log) throw new AppError('Visitor log not found', StatusCodes.NOT_FOUND);
  if (log.residentId !== residentId) throw new AppError('Not your visitor', StatusCodes.FORBIDDEN);
  if (log.status !== VisitorStatus.PENDING) {
    throw new AppError(`Visitor is already ${log.status.toLowerCase()}`, StatusCodes.CONFLICT);
  }

  const updated = await prisma.visitorLog.update({
    where: { id: logId },
    data: {
      status:      action === 'approve' ? VisitorStatus.APPROVED : VisitorStatus.DENIED,
      deniedReason: action === 'deny' ? reason : undefined,
    },
    include: { visitor: true },
  });

  // TODO: trigger push notification to guard
  logger.info(`Visitor ${log.visitor.name} ${action}d by resident ${residentId}`);

  return updated;
}

// Guard marks visitor as checked in
export async function checkIn(logId: string, guardId: string, otp: string) {
  const log = await prisma.visitorLog.findUnique({ where: { id: logId } });
  if (!log) throw new AppError('Visitor log not found', StatusCodes.NOT_FOUND);
  if (log.status !== VisitorStatus.APPROVED) {
    throw new AppError('Visitor must be approved before check-in', StatusCodes.CONFLICT);
  }
  if (log.otp !== otp) throw new AppError('Invalid OTP', StatusCodes.UNAUTHORIZED);
  if (log.otpExpiresAt && log.otpExpiresAt < new Date()) {
    throw new AppError('OTP has expired', StatusCodes.GONE);
  }

  return prisma.visitorLog.update({
    where: { id: logId },
    data: { status: VisitorStatus.CHECKED_IN, checkedInAt: new Date() },
  });
}

// Guard marks visitor as checked out
export async function checkOut(logId: string, guardId: string) {
  const log = await prisma.visitorLog.findUnique({ where: { id: logId } });
  if (!log) throw new AppError('Log not found', StatusCodes.NOT_FOUND);
  if (log.status !== VisitorStatus.CHECKED_IN) {
    throw new AppError('Visitor has not checked in yet', StatusCodes.CONFLICT);
  }

  return prisma.visitorLog.update({
    where: { id: logId },
    data: { status: VisitorStatus.CHECKED_OUT, checkedOutAt: new Date() },
  });
}

// Resident creates a pre-approval OTP for an expected guest
export async function createPreApproval(data: {
  residentId:   string;
  visitorName:  string;
  visitorPhone?: string;
  purpose?:     string;
  validUntil:   Date;
}) {
  const otp = Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit

  return prisma.preApproval.create({
    data: {
      residentId:   data.residentId,
      visitorName:  data.visitorName,
      visitorPhone: data.visitorPhone,
      purpose:      data.purpose || 'Guest',
      otp,
      validUntil:   data.validUntil,
    },
  });
}

// Guard uses pre-approval OTP to fast-approve visitor
export async function usePreApprovalOtp(societyId: string, otp: string, guardId: string) {
  const preApproval = await prisma.preApproval.findFirst({
    where: {
      otp,
      isUsed:     false,
      validFrom:  { lte: new Date() },
      validUntil: { gte: new Date() },
      resident:   { societyId },
    },
    include: { resident: { include: { flat: { include: { block: true } } } } },
  });

  if (!preApproval) throw new AppError('Invalid or expired pre-approval OTP', StatusCodes.NOT_FOUND);

  // Create visitor and mark pre-approval as used
  const [visitor, updatedPreApproval] = await prisma.$transaction([
    prisma.visitor.create({
      data: { societyId, name: preApproval.visitorName, phone: preApproval.visitorPhone, purpose: VisitorPurpose.GUEST },
    }),
    prisma.preApproval.update({ where: { id: preApproval.id }, data: { isUsed: true, usedAt: new Date() } }),
  ]);

  const log = await prisma.visitorLog.create({
    data: {
      visitorId:  visitor.id,
      residentId: preApproval.residentId,
      guardId,
      status:     VisitorStatus.APPROVED,
      checkedInAt: new Date(),
    },
  });

  return { visitor, log, preApproval: updatedPreApproval };
}

// Get entry log for a gate (Guard App)
export async function getEntryLog(gateId: string, page = 1, limit = 20) {
  const skip  = (page - 1) * limit;
  const where = { gateId };

  const [logs, total] = await Promise.all([
    prisma.visitorLog.findMany({
      where,
      skip,
      take:    limit,
      orderBy: { createdAt: 'desc' },
      include: { visitor: true, resident: { include: { user: true, flat: { include: { block: true } } } } },
    }),
    prisma.visitorLog.count({ where }),
  ]);

  return { logs, total, page, limit, totalPages: Math.ceil(total / limit) };
}

// Get pending visitors for a resident
export async function getPendingVisitors(residentId: string) {
  return prisma.visitorLog.findMany({
    where: { residentId, status: VisitorStatus.PENDING },
    orderBy: { createdAt: 'desc' },
    include: { visitor: true, gate: true },
  });
}

// Get visitor history for a resident
export async function getResidentVisitorHistory(residentId: string, page = 1, limit = 20) {
  const skip  = (page - 1) * limit;
  const where = { residentId };
  const [logs, total] = await Promise.all([
    prisma.visitorLog.findMany({
      where,
      skip,
      take:    limit,
      orderBy: { createdAt: 'desc' },
      include: { visitor: true, gate: true },
    }),
    prisma.visitorLog.count({ where }),
  ]);
  return { logs, total, page, limit, totalPages: Math.ceil(total / limit) };
}
