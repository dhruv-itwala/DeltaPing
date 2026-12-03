import Monitor from '../models/Monitor.js';
import Heartbeat from '../models/Heartbeat.js';
import DailyUptime from '../models/DailyUptime.js';
import Incident from '../models/Incident.js';
import User from '../models/User.js';
import { probeService } from './probeService.js';
import { emailAlertService } from './emailAlertService.js';
import { dispatchChannelAlerts } from './channelAlertService.js';
import { eventBus } from './eventBus.js';

class SchedulerService {
  constructor() {
    this.timers = new Map();
    this.retryTimeouts = new Map();
    this.isRunning = false;
  }

  isWithinActiveHours(monitor) {
    if (!monitor.activeHours || !monitor.activeHours.enabled) {
      return true;
    }

    try {
      const { startHour, endHour, timezone } = monitor.activeHours;
      const now = new Date();
      const hourStr = new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        hour12: false,
        timeZone: timezone || 'UTC',
      }).format(now);

      const currentHour = parseInt(hourStr, 10);

      if (startHour <= endHour) {
        return currentHour >= startHour && currentHour < endHour;
      }
      return currentHour >= startHour || currentHour < endHour;
    } catch (e) {
      console.warn(`Timezone check error for monitor ${monitor._id}:`, e.message);
      return true;
    }
  }

  async start() {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log('[Scheduler] Starting probe pool...');

    try {
      const monitors = await Monitor.find({ isActive: true, status: { $ne: 'PAUSED' } });
      console.log(`[Scheduler] Found ${monitors.length} active monitors to register.`);

      for (const monitor of monitors) {
        this.register(monitor);
      }
    } catch (error) {
      console.error('[Scheduler] Error loading monitors:', error.message);
    }
  }

  register(monitor) {
    const id = monitor._id.toString();
    this.unregister(id);

    if (!monitor.isActive || monitor.status === 'PAUSED') {
      return;
    }

    const intervalSec = Math.max(monitor.interval || 840, 20);
    const intervalMs = intervalSec * 1000;

    console.log(`[Scheduler] Registered "${monitor.name}" (${monitor.type}) every ${intervalSec}s`);

    const timer = setInterval(() => {
      this.runCheck(id);
    }, intervalMs);

    this.timers.set(id, timer);

    setTimeout(() => {
      this.runCheck(id);
    }, Math.floor(Math.random() * 2000) + 1000);
  }

  unregister(monitorId) {
    const id = monitorId.toString();
    if (this.timers.has(id)) {
      clearInterval(this.timers.get(id));
      this.timers.delete(id);
    }
    if (this.retryTimeouts.has(id)) {
      clearTimeout(this.retryTimeouts.get(id));
      this.retryTimeouts.delete(id);
    }
  }

  /**
   * Update daily 90-day rollup bucket and recompute 24h / 7d / 30d uptime metrics
   */
  async recordRollups(monitor, result) {
    const todayKey = new Date().toISOString().slice(0, 10); // YYYY-MM-DD (UTC)

    await DailyUptime.findOneAndUpdate(
      { monitorId: monitor._id, date: todayKey },
      {
        $inc: {
          totalChecks: 1,
          upChecks: result.status === 'UP' ? 1 : 0,
          downChecks: result.status === 'DOWN' ? 1 : 0,
          coldBootChecks: result.isColdBoot ? 1 : 0,
          totalLatencyMs: result.latencyMs || 0,
        },
      },
      { upsert: true, new: true }
    );

    // Recompute 24h uptime from Heartbeat
    const oneDayAgo = new Date(Date.now() - 24 * 3600 * 1000);
    const [total24h, up24h] = await Promise.all([
      Heartbeat.countDocuments({ monitorId: monitor._id, createdAt: { $gte: oneDayAgo } }),
      Heartbeat.countDocuments({
        monitorId: monitor._id,
        status: 'UP',
        createdAt: { $gte: oneDayAgo },
      }),
    ]);

    if (total24h > 0) {
      monitor.uptime24h = Math.round((up24h / total24h) * 1000) / 10;
    }

    // Recompute 7d and 30d uptime from DailyUptime
    const date30Ago = new Date(Date.now() - 30 * 86400 * 1000).toISOString().slice(0, 10);
    const date7Ago = new Date(Date.now() - 7 * 86400 * 1000).toISOString().slice(0, 10);

    const dailyDocs = await DailyUptime.find({
      monitorId: monitor._id,
      date: { $gte: date30Ago },
    }).lean();

    let sum30Total = 0;
    let sum30Up = 0;
    let sum7Total = 0;
    let sum7Up = 0;

    for (const d of dailyDocs) {
      sum30Total += d.totalChecks || 0;
      sum30Up += d.upChecks || 0;
      if (d.date >= date7Ago) {
        sum7Total += d.totalChecks || 0;
        sum7Up += d.upChecks || 0;
      }
    }

    if (sum7Total > 0) {
      monitor.uptime7d = Math.round((sum7Up / sum7Total) * 1000) / 10;
    }
    if (sum30Total > 0) {
      monitor.uptime30d = Math.round((sum30Up / sum30Total) * 1000) / 10;
    }
  }

  async runCheck(monitorId) {
    try {
      const monitor = await Monitor.findById(monitorId);
      if (!monitor || !monitor.isActive || monitor.status === 'PAUSED') {
        this.unregister(monitorId);
        return;
      }

      if (!this.isWithinActiveHours(monitor)) {
        return;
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

      await this.recordRollups(monitor, result);

      // Periodic 24h SSL inspection refresh for HTTPS endpoints
      if (
        ['http', 'keepalive', 'keyword', 'ssl'].includes(monitor.type) &&
        monitor.url.startsWith('https:')
      ) {
        const needsSslRefresh =
          !monitor.sslLastCheckedAt ||
          Date.now() - new Date(monitor.sslLastCheckedAt).getTime() > 24 * 3600 * 1000;
        if (needsSslRefresh) {
          monitor.sslInfo = await probeService.checkSSLExpiry(monitor.url);
          monitor.sslLastCheckedAt = new Date();
        }
      }

      monitor.lastCheckedAt = new Date();
      monitor.lastStatusCode = result.statusCode;
      monitor.lastLatencyMs = result.latencyMs;
      monitor.lastColdBootDetected = result.isColdBoot;

      // Clear expired maintenance window automatically
      const inMaintenance =
        monitor.maintenanceUntil && new Date(monitor.maintenanceUntil) > new Date();
      if (monitor.maintenanceUntil && !inMaintenance) {
        monitor.maintenanceUntil = null;
      }

      const previousStatus = monitor.status;

      if (result.status === 'UP') {
        monitor.consecutiveFails = 0;

        if (previousStatus === 'DOWN') {
          monitor.status = 'UP';
          monitor.lastStatusChangeAt = new Date();

          const openIncident = await Incident.findOne({
            monitorId: monitor._id,
            status: 'OPEN',
          }).sort({ startedAt: -1 });

          if (openIncident) {
            openIncident.status = 'RESOLVED';
            openIncident.resolvedAt = new Date();
            openIncident.durationSeconds = Math.round(
              (openIncident.resolvedAt - openIncident.startedAt) / 1000
            );
            await openIncident.save();
            console.log(
              `[Incident Resolved] "${monitor.name}" is back UP (Downtime: ${openIncident.durationSeconds}s)`
            );

            try {
              const user = await User.findById(monitor.userId);
              if (user) {
                await emailAlertService.sendIncidentResolved(user, monitor, openIncident);
                await dispatchChannelAlerts({
                  user,
                  monitor,
                  incident: openIncident,
                  eventType: 'RESOLVED',
                });
              }
            } catch (alertErr) {
              console.error('Alert dispatch error:', alertErr.message);
            }
          }
        } else if (previousStatus === 'PENDING') {
          monitor.status = 'UP';
          monitor.lastStatusChangeAt = new Date();
        }

        await monitor.save();
      } else {
        // Probe returned DOWN
        if (inMaintenance) {
          // Maintenance mode active: record check without opening incident or alerting
          await monitor.save();
        } else {
          monitor.consecutiveFails = (monitor.consecutiveFails || 0) + 1;
          const requiredRetries = monitor.retries || 2;

          if (monitor.consecutiveFails < requiredRetries) {
            console.warn(
              `[Retry Debounce] "${monitor.name}" failed check (${monitor.consecutiveFails}/${requiredRetries}). Retrying in 5s...`
            );
            await monitor.save();

            this.retryTimeouts.set(
              monitorId.toString(),
              setTimeout(() => {
                this.runCheck(monitorId);
              }, 5000)
            );
            return;
          }

          if (previousStatus !== 'DOWN') {
            monitor.status = 'DOWN';
            monitor.lastStatusChangeAt = new Date();

            const incident = await Incident.create({
              monitorId: monitor._id,
              status: 'OPEN',
              startedAt: new Date(),
              errorCause: result.errorMessage || 'Target unreachable or returned error status',
            });

            console.error(`[Incident Opened] "${monitor.name}" is DOWN! Cause: ${result.errorMessage}`);

            try {
              const user = await User.findById(monitor.userId);
              if (user) {
                await emailAlertService.sendIncidentOpened(user, monitor, incident);
                await dispatchChannelAlerts({
                  user,
                  monitor,
                  incident,
                  eventType: 'OPEN',
                });
              }
            } catch (alertErr) {
              console.error('Alert dispatch error:', alertErr.message);
            }
          }

          await monitor.save();
        }
      }

      // Emit real-time update for connected SSE clients
      eventBus.emit('monitor:update', {
        userId: monitor.userId.toString(),
        monitorId: monitor._id.toString(),
        status: monitor.status,
        latencyMs: monitor.lastLatencyMs,
        statusCode: monitor.lastStatusCode,
        isColdBoot: monitor.lastColdBootDetected,
        uptime24h: monitor.uptime24h,
        lastCheckedAt: monitor.lastCheckedAt,
      });
    } catch (err) {
      console.error(`Error in runCheck for ${monitorId}:`, err.message);
    }
  }

  stop() {
    for (const timer of this.timers.values()) {
      clearInterval(timer);
    }
    for (const timeout of this.retryTimeouts.values()) {
      clearTimeout(timeout);
    }
    this.timers.clear();
    this.retryTimeouts.clear();
    this.isRunning = false;
    console.log('[Scheduler] All timers stopped.');
  }
}

export const schedulerService = new SchedulerService();
