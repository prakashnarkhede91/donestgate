import { Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { ApiResponse } from '../types';

export function success<T>(
  res: Response,
  data: T,
  message = 'Success',
  statusCode = StatusCodes.OK,
  meta?: ApiResponse<T>['meta']
): Response {
  return res.status(statusCode).json({ success: true, message, data, ...(meta && { meta }) });
}

export function created<T>(res: Response, data: T, message = 'Created successfully'): Response {
  return res.status(StatusCodes.CREATED).json({ success: true, message, data });
}

export function noContent(res: Response): Response {
  return res.status(StatusCodes.NO_CONTENT).send();
}

export function paginated<T>(
  res: Response,
  data: T[],
  total: number,
  page: number,
  limit: number,
  message = 'Success'
): Response {
  return res.status(StatusCodes.OK).json({
    success: true,
    message,
    data,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}
