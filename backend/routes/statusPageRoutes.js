import express from 'express';
import {
  getStatusPages,
  createStatusPage,
  deleteStatusPage,
  getPublicStatusPage,
  getStatusBadgeSvg,
} from '../controllers/statusPageController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

// Public routes
router.get('/public/:slug', getPublicStatusPage);
router.get('/badge/:monitorId', getStatusBadgeSvg);

// Protected user management routes
router.get('/', protect, getStatusPages);
router.post('/', protect, createStatusPage);
router.delete('/:id', protect, deleteStatusPage);

export default router;

