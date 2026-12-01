import express from 'express';
import {
  getAlertChannels,
  sendPrimaryTestEmail,
  createAlertChannel,
  toggleAlertChannel,
  testAlertChannel,
  deleteAlertChannel,
} from '../controllers/alertController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getAlertChannels);
router.post('/test-email', sendPrimaryTestEmail);
router.post('/', createAlertChannel);
router.patch('/:id/toggle', toggleAlertChannel);
router.post('/:id/test', testAlertChannel);
router.delete('/:id', deleteAlertChannel);

export default router;
