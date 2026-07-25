import { Request } from 'express';
import { UserRole } from '@prisma/client';

// Authenticated request – populated by authMiddleware
export interface AuthRequest extends Request {
  user?: {
    id: string;
    role: UserRole;
    societyId: string | null;
    phone: string;
  };
}

// Standard API response shape
export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
}

// Pagination query params
export interface PaginationQuery {
  page?: number;
  limit?: number;
}
