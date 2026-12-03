import User from '../models/User.js';
import Monitor from '../models/Monitor.js';
import Heartbeat from '../models/Heartbeat.js';
import Incident from '../models/Incident.js';
import DailyUptime from '../models/DailyUptime.js';
import SystemSetting from '../models/SystemSetting.js';
import { schedulerService } from '../services/schedulerService.js';
import { eventBus } from '../services/eventBus.js';

/**
 * Get Platform KPI Metrics
 * GET /api/admin/stats
 */
export const getAdminStats = async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    const activeUsers = await User.countDocuments({ isActive: true });
    const totalMonitors = await Monitor.countDocuments();
    const activeMonitors = await Monitor.countDocuments({ isActive: true, status: { $ne: 'PAUSED' } });
    const downMonitors = await Monitor.countDocuments({ status: 'DOWN' });
    const openIncidents = await Incident.countDocuments({ status: 'OPEN' });

    // Count heartbeats in the last hour
    const oneHourAgo = new Date(Date.now() - 3600 * 1000);
    const pingsLastHour = await Heartbeat.countDocuments({ createdAt: { $gte: oneHourAgo } });

    const memoryUsage = process.memoryUsage();

    res.json({
      users: {
        total: totalUsers,
        active: activeUsers,
      },
      monitors: {
        total: totalMonitors,
        active: activeMonitors,
        down: downMonitors,
      },
      incidents: {
        open: openIncidents,
      },
      throughput: {
        pingsLastHour,
        activeTimers: schedulerService.timers.size,
      },
      system: {
        nodeVersion: process.version,
        uptimeSeconds: Math.floor(process.uptime()),
        heapUsedMB: Math.round((memoryUsage.heapUsed / 1024 / 1024) * 100) / 100,
        heapTotalMB: Math.round((memoryUsage.heapTotal / 1024 / 1024) * 100) / 100,
        rssMB: Math.round((memoryUsage.rss / 1024 / 1024) * 100) / 100,
        workerStatus: schedulerService.isRunning ? 'HEALTHY' : 'STOPPED',
      },
    });
  } catch (error) {
    console.error('Admin stats error:', error.message);
    res.status(500).json({ message: 'Error fetching admin metrics' });
  }
};

/**
 * Get All Platform Users
 * GET /api/admin/users
 */
export const getAllUsers = async (req, res) => {
  try {
    const { search } = req.query;
    const filter = {};

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }

    const users = await User.find(filter).sort({ createdAt: -1 }).select('-password');

    // Attach monitor count to each user
    const usersWithStats = await Promise.all(
      users.map(async (u) => {
        const monitorCount = await Monitor.countDocuments({ userId: u._id });
        return {
          ...u.toObject(),
          monitorCount,
        };
      })
    );

    res.json({ users: usersWithStats });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Toggle User Role (Admin / User)
 * PATCH /api/admin/users/:id/role
 */
export const updateUserRole = async (req, res) => {
  try {
    const { role } = req.body;

    if (!['user', 'admin'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role specified' });
    }

    if (req.user._id.toString() === req.params.id && role !== 'admin') {
      return res.status(400).json({ message: 'You cannot revoke your own administrator privileges' });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ message: `Role updated to ${role}`, user });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Ban or Activate User Account
 * PATCH /api/admin/users/:id/status
 */
export const toggleUserStatus = async (req, res) => {
  try {
    const { isActive } = req.body;

    if (req.user._id.toString() === req.params.id && isActive === false) {
      return res.status(400).json({ message: 'You cannot deactivate your own admin account' });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive: Boolean(isActive) },
      { new: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // If user is banned, pause all their monitors
    if (!user.isActive) {
      const monitors = await Monitor.find({ userId: user._id });
      for (const m of monitors) {
        schedulerService.unregister(m._id);
        m.status = 'PAUSED';
        await m.save();
      }
    }

    res.json({ message: `User account ${user.isActive ? 'activated' : 'deactivated'}`, user });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Get All Platform Monitors
 * GET /api/admin/monitors
 */
export const getAllMonitors = async (req, res) => {
  try {
    const { failingOnly, search } = req.query;
    const filter = {};

    if (failingOnly === 'true') {
      filter.status = 'DOWN';
    }

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { url: { $regex: search, $options: 'i' } },
      ];
    }

    const monitors = await Monitor.find(filter)
      .populate('userId', 'name email')
      .sort({ createdAt: -1 });

    res.json({ monitors });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Pause or Resume Any Monitor (Admin Moderation)
 * PATCH /api/admin/monitors/:id/toggle
 */
export const toggleAdminMonitor = async (req, res) => {
  try {
    const monitor = await Monitor.findById(req.params.id);
    if (!monitor) {
      return res.status(404).json({ message: 'Monitor not found' });
    }

    if (monitor.status === 'PAUSED') {
      monitor.status = 'PENDING';
      await monitor.save();
      schedulerService.register(monitor);
    } else {
      monitor.status = 'PAUSED';
      await monitor.save();
      schedulerService.unregister(monitor._id);
    }

    res.json({
      message: `Monitor ${monitor.status === 'PAUSED' ? 'paused' : 'resumed'} by admin`,
      status: monitor.status,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Delete Any Monitor (Admin Moderation)
 * DELETE /api/admin/monitors/:id
 */
export const deleteAdminMonitor = async (req, res) => {
  try {
    const monitor = await Monitor.findByIdAndDelete(req.params.id);
    if (!monitor) {
      return res.status(404).json({ message: 'Monitor not found' });
    }

    schedulerService.unregister(monitor._id);
    await Promise.all([
      Heartbeat.deleteMany({ monitorId: monitor._id }),
      Incident.deleteMany({ monitorId: monitor._id }),
      DailyUptime.deleteMany({ monitorId: monitor._id }),
    ]);

    res.json({ message: 'Monitor deleted by admin' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Get current Global System Broadcast
 * GET /api/admin/broadcast (and public /api/monitors/broadcast)
 */
export const getBroadcast = async (req, res) => {
  try {
    const setting = await SystemSetting.findOne({ key: 'global_broadcast' }).lean();
    const broadcast = setting?.value || { text: '', level: 'info', active: false };
    res.json({ broadcast });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Set or clear Global System Broadcast & emit via SSE
 * POST /api/admin/broadcast
 */
export const setBroadcast = async (req, res) => {
  try {
    const { text = '', level = 'info', active = false } = req.body || {};
    const normalizedLevel = ['info', 'warning', 'critical'].includes(level) ? level : 'info';
    const trimmedText = String(text).trim();
    const isActive = Boolean(active) && trimmedText.length > 0;

    const payload = {
      text: trimmedText,
      level: normalizedLevel,
      active: isActive,
      updatedAt: new Date().toISOString(),
    };

    await SystemSetting.findOneAndUpdate(
      { key: 'global_broadcast' },
      { $set: { value: payload, updatedBy: req.user._id } },
      { upsert: true, new: true }
    );

    eventBus.emit('broadcast:update', payload);

    res.json({
      message: isActive ? 'Global broadcast published' : 'Global broadcast cleared',
      broadcast: payload,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

