import Monitor from '../models/Monitor.js';
import Heartbeat from '../models/Heartbeat.js';
import Incident from '../models/Incident.js';
import { schedulerService } from '../services/schedulerService.js';
import { probeService } from '../services/probeService.js';
import { validateTargetUrl } from '../utils/validateTargetUrl.js';

/**
 * Get all monitors for the logged-in user with inline heartbeat ticks
 * GET /api/monitors
 */
export const getMonitors = async (req, res) => {
  try {
    const { status, search } = req.query;
    const filter = { userId: req.user._id };

    if (status && status !== 'ALL') {
      filter.status = status.toUpperCase();
    }

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { url: { $regex: search, $options: 'i' } },
      ];
    }

    const monitors = await Monitor.find(filter).sort({ createdAt: -1 }).lean();

    // Attach last 24 heartbeats per monitor for inline uptime bar
    const monitorIds = monitors.map((m) => m._id);
    const heartbeats = await Heartbeat.find({ monitorId: { $in: monitorIds } })
      .sort({ createdAt: -1 })
      .select('monitorId status latencyMs isColdBoot statusCode createdAt')
      .limit(monitorIds.length * 24)
      .lean();

    const hbMap = new Map();
    for (const hb of heartbeats) {
      const key = hb.monitorId.toString();
      if (!hbMap.has(key)) hbMap.set(key, []);
      const arr = hbMap.get(key);
      if (arr.length < 24) arr.push(hb);
    }

    const enrichedMonitors = monitors.map((m) => {
      const recent = (hbMap.get(m._id.toString()) || []).reverse();
      const upCount = recent.filter((h) => h.status === 'UP').length;
      const computedUptime = recent.length > 0 ? Math.round((upCount / recent.length) * 1000) / 10 : 100;
      return {
        ...m,
        recentHeartbeats: recent,
        computedUptime,
      };
    });

    const [total, upCount, downCount, pausedCount, keepAliveCount] = await Promise.all([
      Monitor.countDocuments({ userId: req.user._id }),
      Monitor.countDocuments({ userId: req.user._id, status: 'UP' }),
      Monitor.countDocuments({ userId: req.user._id, status: 'DOWN' }),
      Monitor.countDocuments({ userId: req.user._id, status: 'PAUSED' }),
      Monitor.countDocuments({ userId: req.user._id, isKeepAlive: true }),
    ]);

    res.json({
      monitors: enrichedMonitors,
      stats: {
        total,
        up: upCount,
        down: downCount,
        paused: pausedCount,
        keepAlive: keepAliveCount,
      },
    });
  } catch (error) {
    console.error('Error fetching monitors:', error.message);
    res.status(500).json({ message: 'Error retrieving monitors' });
  }
};

/**
 * Get all incidents across the user's monitors
 * GET /api/monitors/incidents/all
 */
export const getAllUserIncidents = async (req, res) => {
  try {
    const userMonitors = await Monitor.find({ userId: req.user._id }).select('_id name url').lean();
    const monitorMap = new Map(userMonitors.map((m) => [m._id.toString(), m]));
    const monitorIds = userMonitors.map((m) => m._id);

    const incidents = await Incident.find({ monitorId: { $in: monitorIds } })
      .sort({ startedAt: -1 })
      .limit(100)
      .lean();

    const enriched = incidents.map((inc) => {
      const mon = monitorMap.get(inc.monitorId.toString());
      return {
        ...inc,
        monitorName: mon?.name || 'Deleted Monitor',
        monitorUrl: mon?.url || '',
      };
    });

    res.json({ incidents: enriched });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Create a new monitor with Keep-Alive / Render preset support
 * POST /api/monitors
 */
export const createMonitor = async (req, res) => {
  try {
    const currentCount = await Monitor.countDocuments({ userId: req.user._id });
    const maxAllowed = req.user.maxMonitors || 20;

    if (currentCount >= maxAllowed) {
      return res.status(400).json({
        message: `Monitor limit reached (${maxAllowed}). Upgrade or delete old monitors.`,
      });
    }

    const {
      name,
      url,
      type = 'keepalive',
      interval = 840,
      timeout = 15000,
      method = 'HEAD',
      headers = {},
      body,
      keyword,
      isKeepAlive = true,
      activeHours,
    } = req.body;

    if (!name || !url) {
      return res.status(400).json({ message: 'Name and Target URL are required' });
    }

    const urlCheck = validateTargetUrl(url);
    if (!urlCheck.valid) {
      return res.status(400).json({ message: urlCheck.error });
    }
    const formattedUrl = urlCheck.url;

    let sslInfo = { valid: true };
    if (formattedUrl.startsWith('https:')) {
      sslInfo = await probeService.checkSSLExpiry(formattedUrl);
    }

    const monitor = await Monitor.create({
      userId: req.user._id,
      name: name.trim(),
      url: formattedUrl,
      type,
      interval: Number(interval),
      timeout: Number(timeout),
      method,
      headers,
      body,
      keyword,
      isKeepAlive: Boolean(isKeepAlive),
      activeHours,
      sslInfo,
      status: 'PENDING',
    });

    schedulerService.register(monitor);

    res.status(201).json({
      message: 'Monitor created successfully',
      monitor,
    });
  } catch (error) {
    console.error('Create monitor error:', error.message);
    res.status(500).json({ message: error.message || 'Error creating monitor' });
  }
};

/**
 * Update an existing monitor
 * PUT /api/monitors/:id
 */
export const updateMonitor = async (req, res) => {
  try {
    const monitor = await Monitor.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!monitor) {
      return res.status(404).json({ message: 'Monitor not found' });
    }

    const {
      name,
      url,
      type,
      interval,
      timeout,
      method,
      keyword,
      isKeepAlive,
      activeHours,
    } = req.body;

    if (name !== undefined) monitor.name = name.trim();
    if (url !== undefined) {
      const urlCheck = validateTargetUrl(url);
      if (!urlCheck.valid) {
        return res.status(400).json({ message: urlCheck.error });
      }
      monitor.url = urlCheck.url;
    }
    if (type !== undefined) monitor.type = type;
    if (interval !== undefined) monitor.interval = Number(interval);
    if (timeout !== undefined) monitor.timeout = Number(timeout);
    if (method !== undefined) monitor.method = method;
    if (keyword !== undefined) monitor.keyword = keyword || null;
    if (isKeepAlive !== undefined) monitor.isKeepAlive = Boolean(isKeepAlive);
    if (activeHours !== undefined) monitor.activeHours = activeHours;

    await monitor.save();

    if (monitor.status !== 'PAUSED') {
      schedulerService.register(monitor);
    }

    res.json({
      message: 'Monitor updated successfully',
      monitor,
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Error updating monitor' });
  }
};

/**
 * Get monitor telemetry details, charts & logs
 * GET /api/monitors/:id
 */
export const getMonitorById = async (req, res) => {
  try {
    const monitor = await Monitor.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!monitor) {
      return res.status(404).json({ message: 'Monitor not found' });
    }

    const heartbeats = await Heartbeat.find({ monitorId: monitor._id })
      .sort({ createdAt: -1 })
      .limit(50);

    const incidents = await Incident.find({ monitorId: monitor._id })
      .sort({ startedAt: -1 })
      .limit(20);

    res.json({
      monitor,
      heartbeats: heartbeats.reverse(),
      incidents,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Toggle Pause / Resume for a monitor
 * PATCH /api/monitors/:id/toggle
 */
export const toggleMonitor = async (req, res) => {
  try {
    const monitor = await Monitor.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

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
      message: `Monitor ${monitor.status === 'PAUSED' ? 'paused' : 'resumed'}`,
      status: monitor.status,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Run an ad-hoc instant test ping
 * POST /api/monitors/:id/test
 */
export const testMonitorPing = async (req, res) => {
  try {
    const monitor = await Monitor.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!monitor) {
      return res.status(404).json({ message: 'Monitor not found' });
    }

    const result = await probeService.executeProbe(monitor);

    await Heartbeat.create({
      monitorId: monitor._id,
      status: result.status,
      statusCode: result.statusCode,
      latencyMs: result.latencyMs,
      isColdBoot: result.isColdBoot,
      errorMessage: result.errorMessage,
    });

    monitor.lastCheckedAt = new Date();
    monitor.lastStatusCode = result.statusCode;
    monitor.lastLatencyMs = result.latencyMs;
    monitor.lastColdBootDetected = result.isColdBoot;
    if (monitor.status !== 'PAUSED') {
      monitor.status = result.status;
    }
    await monitor.save();

    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Delete a monitor and its history
 * DELETE /api/monitors/:id
 */
export const deleteMonitor = async (req, res) => {
  try {
    const monitor = await Monitor.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!monitor) {
      return res.status(404).json({ message: 'Monitor not found' });
    }

    schedulerService.unregister(monitor._id);
    await Heartbeat.deleteMany({ monitorId: monitor._id });
    await Incident.deleteMany({ monitorId: monitor._id });

    res.json({ message: 'Monitor deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
