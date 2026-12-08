const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const express = require('express');
const cors = require('cors');
const { seedDatabase } = require('./db/seed');

const authRoutes = require('./routes/auth');
const menuRoutes = require('./routes/menu');
const boothRoutes = require('./routes/booths');
const userRoutes = require('./routes/users');
const shiftRoutes = require('./routes/shifts');
const inventoryRoutes = require('./routes/inventory');
const invoiceRoutes = require('./routes/invoices');
const analyticsRoutes = require('./routes/analytics');
const paymentRoutes = require('./routes/payments');
const notificationRoutes = require('./routes/notifications');
const cameraRoutes = require('./routes/cameras');

const app = express();
const PORT = Number(process.env.PORT || 3005);
const HOST = process.env.HOST || '0.0.0.0';

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Static uploads (menu images)
const uploadsPath = path.resolve(__dirname, '../uploads');
if (!process.env.VERCEL) {
  fs.mkdirSync(uploadsPath, { recursive: true });
}
app.use('/uploads', express.static(uploadsPath));

// Lazy DB initialization for serverless (Vercel)
let seedPromise = null;
async function ensureSeeded() {
  if (!seedPromise) {
    seedPromise = seedDatabase().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'GB HotDog POS & Management',
    env: process.env.VERCEL ? 'vercel' : 'server',
    time: new Date().toISOString(),
  });
});

// Ensure DB schema is initialized before handling API routes
app.use('/api', async (req, res, next) => {
  if (req.path === '/health' || req.path === '/payments/exchange-rate') return next();
  try {
    await ensureSeeded();
    next();
  } catch (err) {
    console.error('[SERVER] DB init/connect error:', err.message);
    res.status(503).json({
      error:
        'Không thể kết nối cơ sở dữ liệu MySQL. Vui lòng kiểm tra biến môi trường DB_HOST, DB_USER, DB_PASSWORD, DB_NAME.',
    });
  }
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/booths', boothRoutes);
app.use('/api/users', userRoutes);
app.use('/api/shifts', shiftRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/cameras', cameraRoutes);

// Serve built React SPA in production
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
      return next();
    }
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('[SERVER] Unhandled error:', err);
  res.status(err.status || 500).json({ error: err.message || 'Lỗi máy chủ nội bộ.' });
});

if (!process.env.VERCEL) {
  ensureSeeded()
    .then(() => {
      app.listen(PORT, HOST, () => {
        console.log(`=================================================`);
        console.log(`  GB HotDog Server running on http://${HOST}:${PORT}`);
        console.log(`  Local: http://localhost:${PORT}`);
        console.log(`  Tailscale ready: bind on 0.0.0.0:${PORT}`);
        console.log(`=================================================`);
      });
    })
    .catch((err) => {
      console.error('[SERVER] Startup failed:', err);
      process.exit(1);
    });
}

module.exports = app;
