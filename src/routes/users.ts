import { Router } from 'express';
import { prisma } from '../config/db';
import { requireAuth } from '../middlewares/auth.middleware';
import { attachDbUser, getDbUser } from '../middlewares/user.middleware';
import { getOrCreateActiveCart } from '../services/cart.service';
import { asyncHandler, HttpError } from '../utils/http';

const router = Router();

const optionalString = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

router.post(
  '/sync',
  requireAuth,
  asyncHandler(async (req, res) => {
    const firebaseUser = req.user;
    if (!firebaseUser) throw new HttpError(401, 'Non authentifié');
    if (!firebaseUser.email) {
      throw new HttpError(400, "Le compte Firebase n'a pas d'adresse e-mail (requise)");
    }

    const user = await prisma.user.upsert({
      where: { id: firebaseUser.uid },
      update: {},
      create: {
        id: firebaseUser.uid,
        email: firebaseUser.email,
        firstName: optionalString(req.body?.first_name),
        lastName: optionalString(req.body?.last_name),
        phone: optionalString(req.body?.phone),
        carts: { create: {} }, 
      },
    });

    const cart = await getOrCreateActiveCart(user.id);
    res.json({ ...user, cart_id: cart.id });
  }),
);

router.get(
  '/me',
  requireAuth,
  attachDbUser,
  asyncHandler(async (_req, res) => {
    const user = getDbUser(res);
    const cart = await getOrCreateActiveCart(user.id);
    res.json({ ...user, cart_id: cart.id });
  }),
);

router.patch(
  '/me',
  requireAuth,
  attachDbUser,
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const data = {
      ...('first_name' in body && { firstName: optionalString(body.first_name) }),
      ...('last_name' in body && { lastName: optionalString(body.last_name) }),
      ...('phone' in body && { phone: optionalString(body.phone) }),
    };

    const user = await prisma.user.update({ where: { id: getDbUser(res).id }, data });
    const cart = await getOrCreateActiveCart(user.id);
    res.json({ ...user, cart_id: cart.id });
  }),
);

export default router;