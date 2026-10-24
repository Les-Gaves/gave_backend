import { prisma } from '../config/db';

export async function getOrCreateActiveCart(userId: string) {
  const existing = await prisma.cart.findFirst({
    where: { userId, order: { is: null } },
    orderBy: { id: 'desc' },
  });
  return existing ?? prisma.cart.create({ data: { userId } });
}
