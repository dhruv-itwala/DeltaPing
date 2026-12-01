import express from 'express';
import { adminLogin, getMe, updatePreferences } from '../controllers/authController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/admin/login', adminLogin);
router.get('/me', protect, getMe);
router.patch('/preferences', protect, updatePreferences);

export default router;
