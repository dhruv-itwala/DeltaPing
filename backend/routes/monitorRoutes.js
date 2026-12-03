import express from 'express';
import {
  streamMonitors,
  getMonitors,
  getAllUserIncidents,
  createMonitor,
  updateMonitor,
  getMonitorById,
  toggleMonitor,
  testMonitorPing,
  setMaintenanceWindow,
  deleteMonitor,
} from '../controllers/monitorController.js';
import { getBroadcast } from '../controllers/adminController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

// SSE handles token via ?token= query param because browser EventSource cannot send headers
router.get('/stream', streamMonitors);
// Public read-only system broadcast banner
router.get('/broadcast', getBroadcast);

router.use(protect);

router.get('/', getMonitors);
router.get('/incidents/all', getAllUserIncidents);
router.post('/', createMonitor);
router.get('/:id', getMonitorById);
router.put('/:id', updateMonitor);
router.patch('/:id/toggle', toggleMonitor);
router.post('/:id/test', testMonitorPing);
router.post('/:id/maintenance', setMaintenanceWindow);
router.delete('/:id', deleteMonitor);

export default router;
