import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { Prisma } from '../generated/prisma/index.js';
import { ApiError } from '../middleware/api-error.js';
import { validateBody } from '../middleware/validate-body.js';
import { requireRoles } from '../middleware/auth-session.js';
import { prisma } from '../db/prisma.js';
import { parsePublicId } from '../utils/public-id.js';
import { transactionBodySchema } from '../validators/api-schemas.js';

const router = Router();

function makeReceiptNumber() {
  return `TRX-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

router.post('/', requireRoles('cashier', 'manager'), validateBody(transactionBodySchema), async (request, response) => {
  const requestedItems = Object.entries(request.body.items).map(([id, quantity]) => ({
    menuId: parsePublicId(id, 'M'),
    quantity,
  }));

  const sale = await prisma.$transaction(
    async (transaction) => {
      const menus = await transaction.menu.findMany({
        where: { menuId: { in: requestedItems.map((item) => item.menuId) } },
        include: {
          recipeItems: {
            include: { ingredient: true },
          },
        },
      });
      const menuById = new Map(menus.map((menu) => [menu.menuId.toString(), menu]));
      const lines = requestedItems.map((requested) => {
        const menu = menuById.get(requested.menuId.toString());

        if (!menu) {
          throw new ApiError(404, 'MENU_NOT_FOUND', 'Menu tidak ditemukan.');
        }
        if (!menu.isActive) {
          throw new ApiError(400, 'MENU_UNAVAILABLE', `Menu ${menu.name} sedang tidak tersedia.`);
        }
        if (menu.recipeItems.length === 0) {
          throw new ApiError(400, 'MENU_RECIPE_MISSING', `Resep menu ${menu.name} belum tersedia.`);
        }
        if (menu.recipeItems.some((item) => !item.ingredient.isActive)) {
          throw new ApiError(400, 'INGREDIENT_UNAVAILABLE', `Bahan untuk menu ${menu.name} tidak aktif.`);
        }

        return { ...requested, menu };
      });

      const requiredByIngredient = new Map();
      for (const line of lines) {
        for (const recipeItem of line.menu.recipeItems) {
          const key = recipeItem.ingredientId.toString();
          const required = recipeItem.quantityPerServing.mul(line.quantity);
          const previous = requiredByIngredient.get(key);
          requiredByIngredient.set(
            key,
            previous ? previous.add(required) : required,
          );
        }
      }

      const orderedRequirements = [...requiredByIngredient.entries()].sort((a, b) =>
        BigInt(a[0]) < BigInt(b[0]) ? -1 : 1,
      );

      for (const [ingredientIdText, required] of orderedRequirements) {
        const update = await transaction.ingredient.updateMany({
          where: {
            ingredientId: BigInt(ingredientIdText),
            isActive: true,
            currentStock: { gte: required },
          },
          data: { currentStock: { decrement: required } },
        });

        if (update.count !== 1) {
          throw new ApiError(400, 'INSUFFICIENT_STOCK', 'Stok bahan baku tidak mencukupi');
        }
      }

      const totalAmount = lines.reduce(
        (sum, line) => sum.add(line.menu.price.mul(line.quantity)),
        new Prisma.Decimal(0),
      );
      const createdSale = await transaction.sale.create({
        data: {
          receiptNo: makeReceiptNumber(),
          status: 'completed',
          paymentMethod: request.body.paymentMethod,
          notes: request.body.notes || null,
          orderStatus: 'Menunggu',
          totalAmount,
        },
      });

      for (const line of lines) {
        const saleItem = await transaction.saleItem.create({
          data: {
            saleId: createdSale.saleId,
            menuId: line.menu.menuId,
            menuNameSnapshot: line.menu.name,
            quantity: line.quantity,
            unitPrice: line.menu.price,
            lineTotal: line.menu.price.mul(line.quantity),
          },
        });

        for (const recipeItem of line.menu.recipeItems) {
          const consumed = recipeItem.quantityPerServing.mul(line.quantity);

          await transaction.saleItemIngredient.create({
            data: {
              saleItemId: saleItem.saleItemId,
              ingredientId: recipeItem.ingredientId,
              ingredientNameSnapshot: recipeItem.ingredient.name,
              unitSnapshot: recipeItem.ingredient.baseUnit,
              quantityPerServing: recipeItem.quantityPerServing,
              quantityConsumed: consumed,
            },
          });

          await transaction.inventoryMovement.create({
            data: {
              ingredientId: recipeItem.ingredientId,
              movementType: 'sale',
              quantityDelta: consumed.negated(),
              saleItemId: saleItem.saleItemId,
              saleQuantitySnapshot: consumed,
              note: `Penjualan ${createdSale.receiptNo}`,
            },
          });
        }
      }

      return createdSale;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  response.status(201).json({
    success: true,
    transaction_id: sale.receiptNo,
    timestamp: sale.soldAt.toISOString(),
    message: 'Transaksi berhasil dan stok bahan baku telah terpotong',
  });
});

export default router;
