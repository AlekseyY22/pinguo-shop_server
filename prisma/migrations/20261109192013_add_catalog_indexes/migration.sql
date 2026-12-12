-- CreateIndex
CREATE INDEX "product_subcategory_id_id_idx" ON "product"("subcategory_id", "id");

-- CreateIndex
CREATE INDEX "variant_product_id_id_idx" ON "variant"("product_id", "id");
