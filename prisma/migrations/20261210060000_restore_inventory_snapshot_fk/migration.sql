ALTER TABLE "inventory_movements"
ADD CONSTRAINT "inventory_movements_sale_snapshot_fkey"
FOREIGN KEY ("sale_item_id", "ingredient_id", "sale_quantity_snapshot")
REFERENCES "sale_item_ingredients" ("sale_item_id", "ingredient_id", "quantity_consumed");
