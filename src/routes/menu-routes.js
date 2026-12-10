import { Router } from 'express';
import { prisma } from '../db/prisma.js';
import { formatPublicId } from '../utils/public-id.js';

const router = Router();

const toNumber = (value) => Number(value.toString());

router.get('/', async (_request, response) => {
  const menus = await prisma.menu.findMany({
    orderBy: { menuId: 'asc' },
    include: {
      recipeItems: {
        include: { ingredient: true },
        orderBy: { ingredientId: 'asc' },
      },
    },
  });

  response.json(
    menus.map((menu) => {
      const maxPortions =
        menu.recipeItems.length === 0
          ? 0
          : Math.min(
              ...menu.recipeItems.map((item) =>
                item.ingredient.isActive
                  ? item.ingredient.currentStock
                      .div(item.quantityPerServing)
                      .floor()
                      .toNumber()
                  : 0,
              ),
            );

      return {
        id: formatPublicId('M', menu.menuId),
        name: menu.name,
        category: menu.category,
        price: toNumber(menu.price),
        desc: menu.description,
        icon: menu.icon,
        available: menu.isActive && maxPortions > 0,
        maxPortions: menu.isActive ? maxPortions : 0,
        recipe: Object.fromEntries(
          menu.recipeItems.map((item) => [
            formatPublicId('B', item.ingredientId),
            toNumber(item.quantityPerServing),
          ]),
        ),
      };
    }),
  );
});

export default router;
