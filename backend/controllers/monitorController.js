import jwt from 'jsonwebtoken';
import Monitor from '../models/Monitor.js';
import Heartbeat from '../models/Heartbeat.js';
import Incident from '../models/Incident.js';
import DailyUptime from '../models/DailyUptime.js';
import User from '../models/User.js';
import { schedulerService } from '../services/schedulerService.js';
import { probeService } from '../services/probeService.js';
import { eventBus } from '../services/eventBus.js';
import { validateTargetUrl, validateTargetHost } from '../utils/validateTargetUrl.js';

function normalizeTargetForType({ type, url, port }) {
  if (type === 'tcp' || type === 'dns') {
    const hostCheck = validateTargetHost(url);
    if (!hostCheck.valid) return { valid: false, error: hostCheck.error };

    if (type === 'tcp') {
      const parsedPort = Number(port);
      if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
        return { valid: false, error: 'TCP monitors require a valid port between 1 and 65535' };
      }
      return { valid: true, target: hostCheck.host, port: parsedPort };
    }
    return { valid: true, target: hostCheck.host, port: null };
  }

  const urlCheck = validateTargetUrl(url);
  if (!urlCheck.valid) return { valid: false, error: urlCheck.error };
  return { valid: true, target: urlCheck.url, port: null };
}

function normalizeHeaders(rawHeaders) {
  if (!rawHeaders || typeof rawHeaders !== 'object' || Array.isArray(rawHeaders)) {
    return {};
  }
  const clean = {};
  for (const [k, v] of Object.entries(rawHeaders)) {
    const key = String(k).trim();
    if (key) clean[key] = String(v ?? '');
  }
  return clean;
}

function emitMonitorEvent(monitor) {
  eventBus.emit('monitor:update', {
    userId: monitor.userId.toString(),
    monitorId: monitor._id.toString(),
    status: monitor.status,
    latencyMs: monitor.lastLatencyMs,
    statusCode: monitor.lastStatusCode,
    isColdBoot: monitor.lastColdBootDetected,
    uptime24h: monitor.uptime24h,
    maintenanceUntil: monitor.maintenanceUntil,
    lastCheckedAt: monitor.lastCheckedAt,
  });
}

/**
 * Server-Sent Events (SSE) stream for live monitor updates & global broadcasts
 * GET /api/monitors/stream?token=<jwt>
 */
export const streamMonitors = async (req, res) => {
  let token = req.query.token;
  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({ message: 'Not authorized: No token provided' });
  }

  let user;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'delta_jwt_secret');
    user = await User.findOne({ email: decoded.email }).select('_id isActive').lean();
    if (!user || !user.isActive) {
      return res.status(401).json({ message: 'Not authorized' });
    }
  } catch {
    return res.status(401).json({ message: 'Not authorized: Invalid token' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write(': connected\n\n');

  const userIdStr = user._id.toString();

  const onMonitorUpdate = (payload) => {
    if (payload.userId !== userIdStr) return;
    res.write(`event: monitor:update\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  const onBroadcastUpdate = (payload) => {
    res.write(`event: broadcast:update\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  eventBus.on('monitor:update', onMonitorUpdate);
  eventBus.on('broadcast:update', onBroadcastUpdate);

  const keepaliveTimer = setInterval(() => {
    res.write(': keepalive\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(keepaliveTimer);
    eventBus.off('monitor:update', onMonitorUpdate);
    eventBus.off('broadcast:update', onBroadcastUpdate);
    res.end();
  });
};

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
      port,
      dnsRecordType = 'A',
      dnsExpectedValue = null,
      interval = 840,
      timeout = 15000,
      method = 'HEAD',
      headers = {},
      body = null,
      keyword,
      expectedStatusCodes,
      isKeepAlive = true,
      activeHours,
    } = req.body;

    if (!name || !url) {
      return res.status(400).json({ message: 'Name and Target are required' });
    }

    const targetCheck = normalizeTargetForType({ type, url, port });
    if (!targetCheck.valid) {
      return res.status(400).json({ message: targetCheck.error });
    }

    let sslInfo = { valid: true };
    let sslLastCheckedAt = null;
    if (!['tcp', 'dns'].includes(type) && targetCheck.target.startsWith('https:')) {
      sslInfo = await probeService.checkSSLExpiry(targetCheck.target);
      sslLastCheckedAt = new Date();
    }

    const parsedCodes = Array.isArray(expectedStatusCodes) && expectedStatusCodes.length > 0
      ? expectedStatusCodes.map(Number).filter((n) => Number.isInteger(n) && n >= 100 && n < 600)
      : [200, 201, 204, 301, 302];

    const monitor = await Monitor.create({
      userId: req.user._id,
      name: name.trim(),
      url: targetCheck.target,
      type,
      port: targetCheck.port,
      dnsRecordType: type === 'dns' ? dnsRecordType : 'A',
      dnsExpectedValue: type === 'dns' && dnsExpectedValue ? dnsExpectedValue.trim() : null,
      interval: Number(interval),
      timeout: Number(timeout),
      method,
      headers: normalizeHeaders(headers),
      body: body || null,
      keyword,
      expectedStatusCodes: parsedCodes,
      isKeepAlive: ['tcp', 'dns'].includes(type) ? false : Boolean(isKeepAlive),
      activeHours,
      sslInfo,
      sslLastCheckedAt,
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
      port,
      dnsRecordType,
      dnsExpectedValue,
      interval,
      timeout,
      method,
      headers,
      body,
      keyword,
      expectedStatusCodes,
      isKeepAlive,
      activeHours,
    } = req.body;

    const effectiveType = type !== undefined ? type : monitor.type;
    const effectiveUrl = url !== undefined ? url : monitor.url;
    const effectivePort = port !== undefined ? port : monitor.port;

    if (name !== undefined) monitor.name = name.trim();
    if (type !== undefined) monitor.type = type;

    if (url !== undefined || type !== undefined || port !== undefined) {
      const targetCheck = normalizeTargetForType({
        type: effectiveType,
        url: effectiveUrl,
        port: effectivePort,
      });
      if (!targetCheck.valid) {
        return res.status(400).json({ message: targetCheck.error });
      }
      monitor.url = targetCheck.target;
      monitor.port = targetCheck.port;
      if (!['tcp', 'dns'].includes(effectiveType) && monitor.url.startsWith('https:')) {
        monitor.sslInfo = await probeService.checkSSLExpiry(monitor.url);
        monitor.sslLastCheckedAt = new Date();
      }
    }

    if (dnsRecordType !== undefined) monitor.dnsRecordType = dnsRecordType;
    if (dnsExpectedValue !== undefined) {
      monitor.dnsExpectedValue = dnsExpectedValue ? dnsExpectedValue.trim() : null;
    }
    if (interval !== undefined) monitor.interval = Number(interval);
    if (timeout !== undefined) monitor.timeout = Number(timeout);
    if (method !== undefined) monitor.method = method;
    if (headers !== undefined) monitor.headers = normalizeHeaders(headers);
    if (body !== undefined) monitor.body = body || null;
    if (keyword !== undefined) monitor.keyword = keyword || null;
    if (Array.isArray(expectedStatusCodes) && expectedStatusCodes.length > 0) {
      monitor.expectedStatusCodes = expectedStatusCodes
        .map(Number)
        .filter((n) => Number.isInteger(n) && n >= 100 && n < 600);
    }
    if (isKeepAlive !== undefined) {
      monitor.isKeepAlive = ['tcp', 'dns'].includes(effectiveType) ? false : Boolean(isKeepAlive);
    }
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

    const [heartbeats, incidents, dailyUptime] = await Promise.all([
      Heartbeat.find({ monitorId: monitor._id }).sort({ createdAt: -1 }).limit(50),
      Incident.find({ monitorId: monitor._id }).sort({ startedAt: -1 }).limit(20),
      DailyUptime.find({ monitorId: monitor._id }).sort({ date: -1 }).limit(90).lean(),
    ]);

    res.json({
      monitor,
      heartbeats: heartbeats.reverse(),
      incidents,
      dailyUptime: dailyUptime.reverse(),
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
    emitMonitorEvent(monitor);

    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Set or clear a temporary maintenance window on a monitor
 * POST /api/monitors/:id/maintenance
 */
export const setMaintenanceWindow = async (req, res) => {
  try {
    const monitor = await Monitor.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!monitor) {
      return res.status(404).json({ message: 'Monitor not found' });
    }

    const minutes = Number(req.body?.minutes || 0);
    if (minutes > 0) {
      const clamped = Math.min(minutes, 1440); // Max 24h per quick window
      monitor.maintenanceUntil = new Date(Date.now() + clamped * 60 * 1000);
    } else {
      monitor.maintenanceUntil = null;
    }

    await monitor.save();
    emitMonitorEvent(monitor);

    res.json({
      message: monitor.maintenanceUntil
        ? `Maintenance mode enabled for ${Math.min(minutes, 1440)} minutes`
        : 'Maintenance mode ended',
      maintenanceUntil: monitor.maintenanceUntil,
    });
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
    await Promise.all([
      Heartbeat.deleteMany({ monitorId: monitor._id }),
      Incident.deleteMany({ monitorId: monitor._id }),
      DailyUptime.deleteMany({ monitorId: monitor._id }),
    ]);

    res.json({ message: 'Monitor deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
