import AlertChannel from '../models/AlertChannel.js';
import { emailAlertService } from './emailAlertService.js';

/**
 * Dispatch incident alerts across all active AlertChannels for a user
 */
export async function dispatchChannelAlerts({ user, monitor, incident, eventType }) {
  try {
    const channels = await AlertChannel.find({ userId: user._id, isActive: true });
    if (!channels.length) return;

    const isDown = eventType === 'OPEN';
    const title = isDown
      ? `[DeltaPing] Incident Opened: "${monitor.name}" is DOWN`
      : `[DeltaPing] Resolved: "${monitor.name}" is back UP`;
    const summary = isDown
      ? `Target ${monitor.url} failed checks. Cause: ${incident.errorCause || 'Unreachable'}`
      : `Target ${monitor.url} recovered after ${emailAlertService.formatDuration(incident.durationSeconds)}.`;

    await Promise.allSettled(
      channels.map(async (ch) => {
        if (ch.type === 'email' && ch.config?.emailAddress) {
          if (isDown) {
            await emailAlertService.sendIncidentOpened(
              { ...user.toObject(), email: ch.config.emailAddress, emailAlertsEnabled: true },
              monitor,
              incident
            );
          } else {
            await emailAlertService.sendIncidentResolved(
              { ...user.toObject(), email: ch.config.emailAddress, emailAlertsEnabled: true },
              monitor,
              incident
            );
          }
          return;
        }

        if ((ch.type === 'discord' || ch.type === 'slack' || ch.type === 'webhook') && ch.config?.webhookUrl) {
          const body =
            ch.type === 'discord'
              ? {
                  embeds: [
                    {
                      title,
                      description: summary,
                      color: isDown ? 15548997 : 1096065,
                      timestamp: new Date().toISOString(),
                    },
                  ],
                }
              : {
                  event: eventType,
                  title,
                  message: summary,
                  monitor: { name: monitor.name, url: monitor.url, status: monitor.status },
                };

          await fetch(ch.config.webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(8000),
          });
          return;
        }

        if (ch.type === 'telegram' && ch.config?.botToken && ch.config?.chatId) {
          const tgUrl = `https://api.telegram.org/bot${ch.config.botToken}/sendMessage`;
          await fetch(tgUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: ch.config.chatId,
              text: `${title}\n${summary}`,
            }),
            signal: AbortSignal.timeout(8000),
          });
        }
      })
    );
  } catch (err) {
    console.error('[Alert Channel Dispatch] Error:', err.message);
  }
}

