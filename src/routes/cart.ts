import { Router } from 'express';
import { prisma } from '../config/db';
import { requireAuth } from '../middlewares/auth.middleware';
import { attachDbUser, getDbUser } from '../middlewares/user.middleware';
import { getOrCreateActiveCart } from '../services/cart.service';
import { asyncHandler, HttpError, parseId } from '../utils/http';

const router = Router();
router.use(requireAuth, attachDbUser);

function parseQuantity(value: unknown): number {
  if (!Number.isInteger(value) || (value as number) < 1) {
    throw new HttpError(400, 'quantity doit être un entier >= 1');
  }
  return value as number;
}

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const active = await getOrCreateActiveCart(getDbUser(res).id);
    const cart = await prisma.cart.findUniqueOrThrow({
      where: { id: active.id },
      include: { cartItems: { include: { article: true }, orderBy: { id: 'asc' } } },
    });
    const subtotal =
      cart.cartItems.reduce(
        (sum, i) => sum + Math.round(Number(i.article.price) * 100) * i.quantity,
        0,
      ) / 100;
    res.json({ ...cart, subtotal });
  }),
);

router.post(
  '/items',
  asyncHandler(async (req, res) => {
    const articleId = parseId(req.body?.article_id, 'article_id');
    const quantity = req.body?.quantity === undefined ? 1 : parseQuantity(req.body.quantity);

    const article = await prisma.article.findUnique({ where: { id: articleId } });
    if (!article) throw new HttpError(404, 'Article introuvable');

    const cart = await getOrCreateActiveCart(getDbUser(res).id);
    const existing = await prisma.cartItem.findFirst({ where: { cartId: cart.id, articleId } });

    if ((existing?.quantity ?? 0) + quantity > article.stock) {
      throw new HttpError(409, 'Stock insuffisant');
    }

    const item = existing
      ? await prisma.cartItem.update({
          where: { id: existing.id },
          data: { quantity: { increment: quantity } },
          include: { article: true },
        })
      : await prisma.cartItem.create({
          data: { cartId: cart.id, articleId, quantity },
          include: { article: true },
        });

    res.status(existing ? 200 : 201).json(item);
  }),
);

router.put(
  '/items/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'id');
    const quantity = parseQuantity(req.body?.quantity);
    const cart = await getOrCreateActiveCart(getDbUser(res).id);

    const item = await prisma.cartItem.findFirst({
      where: { id, cartId: cart.id },
      include: { article: true },
    });
    if (!item) throw new HttpError(404, 'Ligne de panier introuvable');
    if (quantity > item.article.stock) throw new HttpError(409, 'Stock insuffisant');

    res.json(
      await prisma.cartItem.update({ where: { id }, data: { quantity }, include: { article: true } }),
    );
  }),
);

router.delete(
  '/items/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'id');
    const cart = await getOrCreateActiveCart(getDbUser(res).id);

    const { count } = await prisma.cartItem.deleteMany({ where: { id, cartId: cart.id } });
    if (count === 0) throw new HttpError(404, 'Ligne de panier introuvable');
    res.status(204).end();
  }),
);

export default router;
