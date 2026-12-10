import cors from 'cors';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { csrfProtection } from './middleware/csrf-protection.js';
import { requireAuth } from './middleware/auth-session.js';
import authRoutes from './routes/auth-routes.js';
import inventoryRoutes from './routes/inventory-routes.js';
import menuRoutes from './routes/menu-routes.js';
import orderRoutes from './routes/order-routes.js';
import forecastRoutes from './routes/forecast-routes.js';
import transactionRoutes from './routes/transaction-routes.js';

const app = express();
const allowedOrigins = (process.env.FRONTEND_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim());

if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use(csrfProtection);

app.get('/api/health', (_request, response) => {
  response.status(200).json({
    success: true,
    status: 'ok',
    service: 'tel-u-coffee-backend',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/ingredients', requireAuth, inventoryRoutes);
app.use('/api/menus', requireAuth, menuRoutes);
app.use('/api/orders', requireAuth, orderRoutes);
app.use('/api/transactions', requireAuth, transactionRoutes);
app.use('/api/forecast', requireAuth, forecastRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
