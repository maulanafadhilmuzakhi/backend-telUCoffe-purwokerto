-- AlterTable
ALTER TABLE "ingredients" ADD COLUMN     "max_stock" DECIMAL(14,3);

-- AlterTable
ALTER TABLE "menus" ADD COLUMN     "category" VARCHAR(60),
ADD COLUMN     "icon" VARCHAR(20);

-- AlterTable
ALTER TABLE "sales" ADD COLUMN     "order_status" VARCHAR(20),
ADD COLUMN     "payment_method" VARCHAR(30);

ALTER TABLE "ingredients"
ADD CONSTRAINT "ingredients_max_stock_nonnegative_check"
CHECK ("max_stock" IS NULL OR "max_stock" >= 0);

ALTER TABLE "sales"
ADD CONSTRAINT "sales_order_status_check"
CHECK ("order_status" IS NULL OR "order_status" IN ('Menunggu', 'Sedang Diracik', 'Selesai'));
