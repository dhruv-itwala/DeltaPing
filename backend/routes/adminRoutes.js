import express from 'express';
import {
  getAdminStats,
  getAllUsers,
  updateUserRole,
  toggleUserStatus,
  getAllMonitors,
  toggleAdminMonitor,
  deleteAdminMonitor,
  getBroadcast,
  setBroadcast,
} from '../controllers/adminController.js';
import { protect } from '../middleware/authMiddleware.js';
import { requireAdmin } from '../middleware/adminMiddleware.js';

const router = express.Router();

// Strict security: Must be authenticated AND have role: 'admin'
router.use(protect);
router.use(requireAdmin);

router.get('/stats', getAdminStats);
router.get('/users', getAllUsers);
router.patch('/users/:id/role', updateUserRole);
router.patch('/users/:id/status', toggleUserStatus);
router.get('/monitors', getAllMonitors);
router.patch('/monitors/:id/toggle', toggleAdminMonitor);
router.delete('/monitors/:id', deleteAdminMonitor);
router.get('/broadcast', getBroadcast);
router.post('/broadcast', setBroadcast);

export default router;
