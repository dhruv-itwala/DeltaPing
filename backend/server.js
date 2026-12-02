import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import { googleAuth, verifyToken } from 'delta-google-authentication';
import { connectDB } from './config/db.js';
import { selfKeepAliveService } from './services/selfKeepAliveService.js';
import { schedulerService } from './services/schedulerService.js';
import { findOrCreateGoogleUser } from './controllers/authController.js';
import authRoutes from './routes/authRoutes.js';
import monitorRoutes from './routes/monitorRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import alertRoutes from './routes/alertRoutes.js';
import statusPageRoutes from './routes/statusPageRoutes.js';
import User from './models/User.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.set('trust proxy', 1);

// Connect to MongoDB
connectDB();

// Security Headers (allow cross-origin embedding for SVG status badges)
app.use(
  helmet({
    crossOriginResourcePolicy: false,
  })
);

// Rate Limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests, please try again shortly.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts, please wait a few minutes.' },
});

// Middleware
const allowedOrigins = [
  process.env.CLIENT_URL || 'http://localhost:5173',
  process.env.ADMIN_URL || 'http://localhost:5174',
];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin) || process.env.NODE_ENV !== 'production') {
        return callback(null, true);
      }
      return callback(new Error('CORS policy: Not allowed by CORS'));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/api', apiLimiter);
app.use('/auth', authLimiter);
app.use('/api/auth', authLimiter);

// Initialize delta-google-authentication (User Frontend OAuth)
const publicBackendBase = (process.env.SELF_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');

googleAuth.init(app, {
  clientID: process.env.GOOGLE_CLIENT_ID || 'dummy_client_id',
  clientSecret: process.env.GOOGLE_CLIENT_SECRET || 'dummy_client_secret',
  callbackURL:
    process.env.GOOGLE_CALLBACK_URL ||
    `${publicBackendBase}/auth/google/callback`,
  jwtSecret: process.env.JWT_SECRET || 'delta_jwt_secret',
  redirectURL: process.env.FRONTEND_DASHBOARD_URL || process.env.CLIENT_URL || 'http://localhost:5173',
  findOrCreateUser: findOrCreateGoogleUser,
});

/**
 * Protected user endpoint for delta-react-google-authentication useGoogleAuth hook
 */
app.get('/protected', verifyToken, async (req, res) => {
  try {
    let dbUser = null;
    if (req.user?.email) {
      dbUser = await User.findOne({ email: req.user.email.toLowerCase() }).select('-password');
    }

    const mergedUser = {
      _id: dbUser?._id,
      googleId: req.user.googleId || dbUser?.googleId,
      name: dbUser?.name || req.user.name,
      email: dbUser?.email || req.user.email,
      profilePic: dbUser?.avatar || req.user.profilePic || '',
      role: dbUser?.role || 'user',
      isActive: dbUser?.isActive ?? true,
      maxMonitors: dbUser?.maxMonitors || 20,
      emailAlertsEnabled: dbUser?.emailAlertsEnabled ?? true,
    };

    res.json({
      message: 'Protected Route Accessed',
      user: mergedUser,
    });
  } catch (error) {
    console.error('Error in /protected route:', error.message);
    res.status(500).json({ message: 'Error retrieving user profile' });
  }
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/monitors', monitorRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/status-pages', statusPageRoutes);
app.use('/api/admin', adminRoutes);

// Health Check & Self-Keep-Alive Endpoint
const serverStartTime = Date.now();

app.get('/api/health', (req, res) => {
  const memoryUsage = process.memoryUsage();
  res.status(200).json({
    status: 'UP',
    platform: 'DeltaPing Engine',
    uptimeSeconds: Math.floor((Date.now() - serverStartTime) / 1000),
    timestamp: new Date().toISOString(),
    system: {
      nodeVersion: process.version,
      heapUsedMB: Math.round((memoryUsage.heapUsed / 1024 / 1024) * 100) / 100,
      heapTotalMB: Math.round((memoryUsage.heapTotal / 1024 / 1024) * 100) / 100,
    },
  });
});

app.head('/api/health', (req, res) => {
  res.status(200).end();
});

// Root welcome
app.get('/', (req, res) => {
  res.json({
    name: 'DeltaPing API',
    version: '1.0.0',
    documentation: 'https://github.com/Dhruv-Itwala/DeltaPing',
    author: 'Dhruv Itwala',
    status: 'Operational',
  });
});

// Start Server
app.listen(PORT, async () => {
  console.log(`\n======================================================`);
  console.log(`[DeltaPing] Server running on port ${PORT}`);
  console.log(`[DeltaPing] Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`[DeltaPing] Healthcheck: http://localhost:${PORT}/api/health`);
  console.log(`[DeltaPing] Admin API: http://localhost:${PORT}/api/admin/stats`);
  console.log(`======================================================\n`);

  await schedulerService.start();

  if (process.env.NODE_ENV === 'production' || process.env.ENABLE_SELF_PING === 'true') {
    selfKeepAliveService.start();
  }
});
