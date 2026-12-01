import Monitor from '../models/Monitor.js';
import Heartbeat from '../models/Heartbeat.js';
import Incident from '../models/Incident.js';
import User from '../models/User.js';
import { probeService } from './probeService.js';
import { emailAlertService } from './emailAlertService.js';
import { dispatchChannelAlerts } from './channelAlertService.js';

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
      } else {
        return currentHour >= startHour || currentHour < endHour;
      }
    } catch (e) {
      console.warn(`Timezone check error for monitor ${monitor._id}:`, e.message);
      return true;
    }
  }

  async start() {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log('⏰ [Scheduler] Starting probe pool...');

    try {
      const monitors = await Monitor.find({ isActive: true, status: { $ne: 'PAUSED' } });
      console.log(`📡 [Scheduler] Found ${monitors.length} active monitors to register.`);

      for (const monitor of monitors) {
        this.register(monitor);
      }
    } catch (error) {
      console.error('❌ [Scheduler] Error loading monitors:', error.message);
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

    console.log(`⏱️  [Scheduler] Registered "${monitor.name}" every ${intervalSec}s`);

    const timer = setInterval(() => {
      this.runCheck(id);
    }, intervalMs);

    this.timers.set(id, timer);

    // Initial run with slight jitter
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

      // Record Heartbeat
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

      const previousStatus = monitor.status;

      if (result.status === 'UP') {
        monitor.consecutiveFails = 0;

        if (previousStatus === 'DOWN') {
          monitor.status = 'UP';
          monitor.lastStatusChangeAt = new Date();

          // Resolve Open Incident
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
            console.log(`💚 [Incident Resolved] "${monitor.name}" is back UP (Downtime: ${openIncident.durationSeconds}s)`);

            // Dispatch Incident Resolved Email & Channel Alerts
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
            } catch (emailErr) {
              console.error('Alert dispatch error:', emailErr.message);
            }
          }
        } else if (previousStatus === 'PENDING') {
          monitor.status = 'UP';
          monitor.lastStatusChangeAt = new Date();
        }

        await monitor.save();
      } else {
        // Probe returned DOWN
        monitor.consecutiveFails = (monitor.consecutiveFails || 0) + 1;
        const requiredRetries = monitor.retries || 2;

        if (monitor.consecutiveFails < requiredRetries) {
          console.warn(`⚠️ [Retry Debounce] "${monitor.name}" failed check (${monitor.consecutiveFails}/${requiredRetries}). Retrying in 5s...`);
          await monitor.save();

          this.retryTimeouts.set(
            monitorId.toString(),
            setTimeout(() => {
              this.runCheck(monitorId);
            }, 5000)
          );
          return;
        }

        // Confirmed Outage
        if (previousStatus !== 'DOWN') {
          monitor.status = 'DOWN';
          monitor.lastStatusChangeAt = new Date();

          // Create Open Incident
          const incident = await Incident.create({
            monitorId: monitor._id,
            status: 'OPEN',
            startedAt: new Date(),
            errorCause: result.errorMessage || 'Target unreachable or returned error status',
          });

          console.error(`🚨 [Incident Opened] "${monitor.name}" is DOWN! Cause: ${result.errorMessage}`);

          // Dispatch Incident Opened Email & Channel Alerts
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
          } catch (emailErr) {
            console.error('Alert dispatch error:', emailErr.message);
          }
        }

        await monitor.save();
      }
    } catch (err) {
      console.error(`Error in runCheck for ${monitorId}:`, err.message);
    }
  }

  stop() {
    for (const [id, timer] of this.timers.entries()) {
      clearInterval(timer);
    }
    for (const [id, timeout] of this.retryTimeouts.entries()) {
      clearTimeout(timeout);
    }
    this.timers.clear();
    this.retryTimeouts.clear();
    this.isRunning = false;
    console.log('🛑 [Scheduler] All timers stopped.');
  }
}

export const schedulerService = new SchedulerService();
