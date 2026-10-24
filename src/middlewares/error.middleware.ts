import type { ErrorRequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { HttpError } from '../utils/http';

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const map: Record<string, [number, string]> = {
      P2002: [409, "Doublon (contrainte d'unicité)"],
      P2003: [400, 'Référence invalide (clé étrangère)'],
      P2025: [404, 'Ressource introuvable'],
    };
    const hit = map[err.code];
    if (hit) {
      res.status(hit[0]).json({ error: hit[1] });
      return;
    }
  }

  const status = err?.status ?? err?.statusCode;
  if (Number.isInteger(status) && status >= 400 && status < 500) {
    res.status(status).json({ error: err.expose === true ? err.message : 'Requête invalide' });
    return;
  }

  console.error(err);
  res.status(500).json({ error: 'Erreur serveur' });
};
