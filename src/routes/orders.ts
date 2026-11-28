import { Router } from 'express';
import { OrderStatus, type Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { requireAuth } from '../middlewares/auth.middleware';
import { attachDbUser, getDbUser } from '../middlewares/user.middleware';
import { isAdmin, requireAdmin } from '../middlewares/admin.middleware';
import { asyncHandler, HttpError, parseId } from '../utils/http';

const ORDER_STATUSES = Object.values(OrderStatus) as string[];

const VALIDATING_STATUSES: OrderStatus[] = [
  OrderStatus.paid,
  OrderStatus.processing,
  OrderStatus.shipped,
  OrderStatus.delivered,
];

const orderInclude = {
  cart: { include: { cartItems: { include: { article: true } } } },
  user: { select: { email: true } },
} satisfies Prisma.OrderInclude;

const router = Router();
router.use(requireAuth, attachDbUser);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const user = getDbUser(res);
    const address =
      typeof req.body?.shipping_address === 'string' ? req.body.shipping_address.trim() : '';
    if (address.length < 5) throw new HttpError(400, 'shipping_address requis');

    const order = await prisma.$transaction(async (tx) => {
      const cart = await tx.cart.findFirst({
        where: { userId: user.id, order: { is: null } },
        include: { cartItems: { include: { article: true } } },
        orderBy: { id: 'desc' },
      });
      if (!cart || cart.cartItems.length === 0) throw new HttpError(400, 'Le panier est vide');

      let totalCents = 0;
      for (const item of cart.cartItems) {
        const updated = await tx.article.updateMany({
          where: { id: item.articleId, stock: { gte: item.quantity } },
          data: { stock: { decrement: item.quantity } },
        });
        if (updated.count === 0) {
          throw new HttpError(409, `Stock insuffisant : ${item.article.name}`);
        }
        totalCents += Math.round(Number(item.article.price) * 100) * item.quantity;
      }

      const created = await tx.order.create({
        data: {
          userId: user.id,
          cartId: cart.id, 
          totalAmount: totalCents / 100,
          shippingAddress: address,
          status: OrderStatus.pending,
        },
        include: orderInclude,
      });

      await tx.cart.create({ data: { userId: user.id } }); 
      return created;
    });

    res.status(201).json(order);
  }),
);

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const where = isAdmin(res) ? {} : { userId: getDbUser(res).id };
    res.json(
      await prisma.order.findMany({ where, include: orderInclude, orderBy: { orderedAt: 'desc' } }),
    );
  }),
);

router.patch(
  '/:id/status',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'id');
    const status = req.body?.status;
    if (!ORDER_STATUSES.includes(status)) {
      throw new HttpError(400, `status doit être : ${ORDER_STATUSES.join(', ')}`);
    }

    const current = await prisma.order.findUnique({ where: { id } });
    if (!current) throw new HttpError(404, 'Commande introuvable');

    const stamp =
      VALIDATING_STATUSES.includes(status) && !current.validatedAt ? { validatedAt: new Date() } : {};

    res.json(
      await prisma.order.update({
        where: { id },
        data: { status, ...stamp },
        include: orderInclude,
      }),
    );
  }),
);

export default router;
