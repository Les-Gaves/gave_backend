import { Router } from 'express';
import { prisma } from '../config/db';
import { requireAuth } from '../middlewares/auth.middleware';
import { attachDbUser } from '../middlewares/user.middleware';
import { requireAdmin } from '../middlewares/admin.middleware';
import { generateV4ReadSignedUrl } from '../services/storage.service';
import { asyncHandler, HttpError, parseId } from '../utils/http';

const router = Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const where =
      req.query.category_id !== undefined
        ? { categoryId: parseId(req.query.category_id, 'category_id') }
        : {};
    const articles = await prisma.article.findMany({ where, orderBy: { id: 'asc' } });
    const withUrls = await Promise.all(
      articles.map(async (article) => ({
        ...article,
        imageUrl: article.imagePath
          ? await generateV4ReadSignedUrl(article.imagePath, 60).catch(() => null)
          : null,
      })),
    );
    res.json(withUrls);
  }),
);

router.post(
  '/',
  requireAuth,
  attachDbUser,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { name, category_id, price, stock = 0, description, image_path } = req.body ?? {};

    if (typeof name !== 'string' || !name.trim()) throw new HttpError(400, 'name requis');
    const categoryId = parseId(category_id, 'category_id');
    const priceNum = Number(price);
    if (!Number.isFinite(priceNum) || priceNum < 0) throw new HttpError(400, 'price invalide');
    if (!Number.isInteger(stock) || stock < 0) throw new HttpError(400, 'stock invalide');

    const article = await prisma.article.create({
      data: {
        name: name.trim(),
        categoryId,
        price: priceNum,
        stock,
        description: typeof description === 'string' ? description : null,
        imagePath: typeof image_path === 'string' ? image_path : null,
      },
    });
    res.status(201).json(article);
  }),
);

export default router;
