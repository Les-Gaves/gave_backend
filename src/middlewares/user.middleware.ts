import type { Response } from 'express';
import type { User } from '@prisma/client';
import { prisma } from '../config/db';
import { asyncHandler, HttpError } from '../utils/http';

export const attachDbUser = asyncHandler(async (req, res, next) => {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Non authentifié');

  const user = await prisma.user.findUnique({ where: { id: uid } });
  if (!user) throw new HttpError(403, 'Utilisateur non synchronisé : appelez POST /api/users/sync');

  res.locals.dbUser = user;
  next();
});

export const getDbUser = (res: Response): User => res.locals.dbUser as User;
