-- CreateIndex
CREATE INDEX IF NOT EXISTS "articles_category_id_idx" ON "articles"("category_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "carts_user_id_idx" ON "carts"("user_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "cart_items_cart_id_idx" ON "cart_items"("cart_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "orders_user_id_idx" ON "orders"("user_id");
