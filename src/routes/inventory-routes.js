import { Router } from 'express';
import { Prisma } from '../generated/prisma/index.js';
import { ApiError } from '../middleware/api-error.js';
import { validateBody } from '../middleware/validate-body.js';
import { requireRoles } from '../middleware/auth-session.js';
import { prisma } from '../db/prisma.js';
import { parsePublicId, formatPublicId } from '../utils/public-id.js';
import { restockBodySchema } from '../validators/api-schemas.js';

const router = Router();

const toNumber = (value) => Number(value.toString());
const displayUnit = (unit) => (unit === 'g' ? 'gr' : unit);

router.get('/', async (_request, response) => {
  const ingredients = await prisma.ingredient.findMany({
    where: { isActive: true },
    orderBy: { ingredientId: 'asc' },
  });

  response.json(
    ingredients.map((ingredient) => ({
      id: formatPublicId('B', ingredient.ingredientId),
      name: ingredient.name,
      unit: displayUnit(ingredient.baseUnit),
      stock: toNumber(ingredient.currentStock),
      min: toNumber(ingredient.minStock),
      max: ingredient.maxStock === null ? null : toNumber(ingredient.maxStock),
    })),
  );
});

router.post('/:id/restock', requireRoles('manager'), validateBody(restockBodySchema), async (request, response) => {
  const ingredientId = parsePublicId(request.params.id, 'B');
  const amount = new Prisma.Decimal(request.body.amount);

  const updatedIngredient = await prisma.$transaction(async (transaction) => {
    const ingredient = await transaction.ingredient.findUnique({ where: { ingredientId } });

    if (!ingredient || !ingredient.isActive) {
      throw new ApiError(404, 'INGREDIENT_NOT_FOUND', 'Bahan baku tidak ditemukan.');
    }

    if (ingredient.maxStock !== null) {
      const nextStock = new Prisma.Decimal(ingredient.currentStock).add(amount);
      if (nextStock.gt(ingredient.maxStock)) {
        throw new ApiError(409, 'RESTOCK_EXCEEDS_MAX', 'Jumlah restock melebihi batas maksimum stok.', {
          current_stock: toNumber(ingredient.currentStock),
          requested: request.body.amount,
          max_stock: toNumber(ingredient.maxStock),
        });
      }
    }

    const updated = await transaction.ingredient.update({
      where: { ingredientId },
      data: { currentStock: { increment: amount } },
    });

    await transaction.inventoryMovement.create({
      data: {
        ingredientId,
        movementType: 'restock',
        quantityDelta: amount,
        note: 'Restock melalui API',
      },
    });

    return updated;
  });

  response.json({
    success: true,
    message: 'Stok berhasil ditambahkan',
    updated_stock: toNumber(updatedIngredient.currentStock),
  });
});

export default router;
