import { Router } from 'express';
import { ApiError } from '../middleware/api-error.js';
import { validateBody } from '../middleware/validate-body.js';
import { requireRoles } from '../middleware/auth-session.js';
import { prisma } from '../db/prisma.js';
import { orderStatusBodySchema } from '../validators/api-schemas.js';

const router = Router();
const nextStatus = {
  Menunggu: 'Sedang Diracik',
  'Sedang Diracik': 'Selesai',
};

const formatTime = (date) =>
  new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(date);

router.get('/', requireRoles('barista', 'manager'), async (_request, response) => {
  const orders = await prisma.sale.findMany({
    where: { orderStatus: { not: null } },
    orderBy: [{ soldAt: 'desc' }, { saleId: 'desc' }],
    take: 100,
    include: {
      saleItems: {
        orderBy: { saleItemId: 'asc' },
      },
    },
  });

  response.json(
    orders.map((order) => ({
      id: order.receiptNo,
      time: formatTime(order.soldAt),
      method: order.paymentMethod,
      status: order.orderStatus,
      notes: order.notes,
      items: order.saleItems.map((item) => ({
        name: item.menuNameSnapshot,
        qty: item.quantity,
        note: order.notes,
      })),
    })),
  );
});

router.patch('/:id/status', requireRoles('barista', 'manager'), validateBody(orderStatusBodySchema), async (request, response) => {
  if (!request.params.id.startsWith('TRX-')) {
    throw new ApiError(400, 'INVALID_ID', 'ID transaksi tidak valid.');
  }

  const order = await prisma.sale.findUnique({
    where: { receiptNo: request.params.id },
    select: { saleId: true, receiptNo: true, orderStatus: true },
  });

  if (!order || order.orderStatus === null) {
    throw new ApiError(404, 'ORDER_NOT_FOUND', 'Pesanan tidak ditemukan.');
  }

  const requestedStatus = request.body.status;
  if (requestedStatus === order.orderStatus) {
    return response.json({
      success: true,
      id: order.receiptNo,
      status: order.orderStatus,
      message: 'Status pesanan sudah sesuai.',
    });
  }

  if (nextStatus[order.orderStatus] !== requestedStatus) {
    throw new ApiError(409, 'INVALID_STATUS_TRANSITION', 'Perubahan status pesanan tidak valid.', {
      current: order.orderStatus,
      requested: requestedStatus,
    });
  }

  const update = await prisma.sale.updateMany({
    where: { saleId: order.saleId, orderStatus: order.orderStatus },
    data: { orderStatus: requestedStatus },
  });

  if (update.count !== 1) {
    throw new ApiError(409, 'ORDER_STATUS_CONFLICT', 'Status pesanan baru saja berubah. Muat ulang antrean.');
  }

  response.json({
    success: true,
    id: order.receiptNo,
    status: requestedStatus,
    message: 'Status pesanan berhasil diperbarui.',
  });
});

export default router;
