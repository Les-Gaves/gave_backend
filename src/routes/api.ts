import { Router } from 'express';
import users from './users';
import categories from './categories';
import articles from './articles';
import cart from './cart';
import orders from './orders';
import files from './files';

const router = Router();

router.use('/users', users);
router.use('/categories', categories);
router.use('/articles', articles);
router.use('/cart', cart);
router.use('/orders', orders);
router.use('/files', files);

export default router;
