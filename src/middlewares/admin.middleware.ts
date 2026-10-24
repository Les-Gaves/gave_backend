import type { RequestHandler, Response } from 'express';
import { UserRole } from '@prisma/client';
import { getDbUser } from './user.middleware';

export const isAdmin = (res: Response): boolean => getDbUser(res).role === UserRole.admin;

export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (!isAdmin(res)) {
    res.status(403).json({ error: 'Accès réservé aux administrateurs' });
    return;
  }
  next();
};
