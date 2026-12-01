import express from 'express';
import {
  getMonitors,
  getAllUserIncidents,
  createMonitor,
  updateMonitor,
  getMonitorById,
  toggleMonitor,
  testMonitorPing,
  deleteMonitor,
} from '../controllers/monitorController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getMonitors);
router.get('/incidents/all', getAllUserIncidents);
router.post('/', createMonitor);
router.get('/:id', getMonitorById);
router.put('/:id', updateMonitor);
router.patch('/:id/toggle', toggleMonitor);
router.post('/:id/test', testMonitorPing);
router.delete('/:id', deleteMonitor);

export default router;
