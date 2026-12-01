import StatusPage from '../models/StatusPage.js';
import Monitor from '../models/Monitor.js';
import Heartbeat from '../models/Heartbeat.js';

/**
 * Get user's status pages
 * GET /api/status-pages
 */
export const getStatusPages = async (req, res) => {
  try {
    const pages = await StatusPage.find({ userId: req.user._id })
      .populate('monitors', 'name url status lastLatencyMs')
      .sort({ createdAt: -1 });
    res.json({ pages });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Create a new public status page
 * POST /api/status-pages
 */
export const createStatusPage = async (req, res) => {
  try {
    const { title, slug, description, monitors = [] } = req.body;
    if (!title || !slug) {
      return res.status(400).json({ message: 'Title and URL slug are required' });
    }

    const cleanSlug = slug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]/g, '-');

    const existing = await StatusPage.findOne({ slug: cleanSlug });
    if (existing) {
      return res.status(400).json({ message: 'This slug is already in use. Choose another.' });
    }

    const page = await StatusPage.create({
      userId: req.user._id,
      title: title.trim(),
      slug: cleanSlug,
      description: description || '',
      monitors,
      isPublic: true,
    });

    const populated = await StatusPage.findById(page._id).populate(
      'monitors',
      'name url status lastLatencyMs'
    );

    res.status(201).json({ message: 'Status page created', page: populated });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Delete a status page
 * DELETE /api/status-pages/:id
 */
export const deleteStatusPage = async (req, res) => {
  try {
    const page = await StatusPage.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!page) return res.status(404).json({ message: 'Status page not found' });
    res.json({ message: 'Status page deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Public status page viewer
 * GET /api/status-pages/public/:slug
 */
export const getPublicStatusPage = async (req, res) => {
  try {
    const page = await StatusPage.findOne({ slug: req.params.slug.toLowerCase(), isPublic: true })
      .populate('monitors', 'name url status lastLatencyMs lastCheckedAt isKeepAlive interval')
      .lean();

    if (!page) {
      return res.status(404).json({ message: 'Status page not found' });
    }

    const monitorIds = page.monitors.map((m) => m._id);
    const heartbeats = await Heartbeat.find({ monitorId: { $in: monitorIds } })
      .sort({ createdAt: -1 })
      .limit(monitorIds.length * 30)
      .lean();

    const hbMap = new Map();
    for (const hb of heartbeats) {
      const k = hb.monitorId.toString();
      if (!hbMap.has(k)) hbMap.set(k, []);
      if (hbMap.get(k).length < 30) hbMap.get(k).push(hb);
    }

    const enrichedMonitors = page.monitors.map((m) => ({
      ...m,
      recentHeartbeats: (hbMap.get(m._id.toString()) || []).reverse(),
    }));

    const hasDown = enrichedMonitors.some((m) => m.status === 'DOWN');
    const overallStatus = hasDown ? 'PARTIAL_OUTAGE' : 'OPERATIONAL';

    res.json({
      title: page.title,
      description: page.description,
      slug: page.slug,
      overallStatus,
      monitors: enrichedMonitors,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Dynamic SVG status badge
 * GET /api/status-pages/badge/:monitorId
 */
export const getStatusBadgeSvg = async (req, res) => {
  try {
    const monitor = await Monitor.findById(req.params.monitorId).select('name status').lean();
    const label = monitor?.name ? monitor.name.slice(0, 24) : 'DeltaPing';
    const status = monitor?.status || 'UNKNOWN';
    const color =
      status === 'UP' ? '#10b981' : status === 'DOWN' ? '#ef4444' : '#64748b';
    const statusText = status === 'UP' ? 'online' : status.toLowerCase();

    const leftWidth = Math.max(70, label.length * 7 + 16);
    const rightWidth = Math.max(54, statusText.length * 7 + 16);
    const totalWidth = leftWidth + rightWidth;

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="20" role="img" aria-label="${label}: ${statusText}">
  <rect width="${leftWidth}" height="20" fill="#1e293b" rx="3"/>
  <rect x="${leftWidth}" width="${rightWidth}" height="20" fill="${color}" rx="3"/>
  <rect x="${leftWidth}" width="4" height="20" fill="${color}"/>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,sans-serif" font-size="11">
    <text x="${leftWidth / 2}" y="14">${label}</text>
    <text x="${leftWidth + rightWidth / 2}" y="14" font-weight="bold">${statusText}</text>
  </g>
</svg>`;

    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'no-cache, max-age=30');
    res.send(svg);
  } catch (error) {
    res.status(500).send('');
  }
};

