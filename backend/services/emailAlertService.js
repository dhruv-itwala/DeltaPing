import { Resend } from 'resend';

class EmailAlertService {
  getClient() {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey || apiKey === 're_your_resend_api_key') {
      return null;
    }
    return new Resend(apiKey);
  }

  getFromEmail() {
    return process.env.ALERT_FROM_EMAIL || 'DeltaPing Alerts <onboarding@resend.dev>';
  }

  formatDuration(seconds) {
    if (!seconds || seconds <= 0) return '< 1 min';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins === 0) return `${secs}s`;
    return `${mins}m ${secs}s`;
  }

  async dispatchEmail({ to, subject, html }) {
    const resend = this.getClient();
    if (!resend) {
      console.log(`[Email Alert - Simulated] To: ${to} | Subject: ${subject}`);
      return { simulated: true };
    }

    const result = await resend.emails.send({
      from: this.getFromEmail(),
      to,
      subject,
      html,
    });

    if (result?.error) {
      throw new Error(result.error.message || 'Resend delivery failed');
    }

    console.log(`[Email Alert] Delivered to ${to} | Subject: ${subject}`);
    return { simulated: false, id: result?.data?.id };
  }

  async sendIncidentOpened(user, monitor, incident) {
    if (!user?.email || user.emailAlertsEnabled === false) return;

    const subject = `[DeltaPing] Incident Opened: "${monitor.name}" is DOWN`;
    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #090c12; color: #f8fafc; padding: 32px 16px;">
        <div style="max-width: 560px; margin: 0 auto; background-color: #131926; border: 1px solid #ef4444; border-radius: 12px; overflow: hidden;">
          <div style="background-color: #ef4444; color: #ffffff; padding: 16px 24px; font-weight: 700; font-size: 16px;">
            Incident Opened: Service Unreachable
          </div>
          <div style="padding: 24px;">
            <p style="font-size: 15px; color: #94a3b8; margin-top: 0;">
              Hello ${user.name || 'Developer'},
            </p>
            <p style="font-size: 15px; color: #f8fafc; line-height: 1.5;">
              DeltaPing detected that <strong>${monitor.name}</strong> failed consecutive checks and is now marked as <strong>DOWN</strong>.
            </p>
            <div style="background-color: #0e131d; border: 1px solid #1c2436; border-radius: 8px; padding: 16px; margin: 20px 0;">
              <div style="margin-bottom: 10px;">
                <span style="font-size: 11px; text-transform: uppercase; color: #64748b;">Target URL</span>
                <div style="font-family: monospace; font-size: 13px; color: #38bdf8; word-break: break-all;">${monitor.url}</div>
              </div>
              <div style="margin-bottom: 10px;">
                <span style="font-size: 11px; text-transform: uppercase; color: #64748b;">Error Cause</span>
                <div style="font-size: 14px; color: #ef4444; font-weight: 600;">${incident.errorCause || 'Target timed out or returned error status'}</div>
              </div>
              <div>
                <span style="font-size: 11px; text-transform: uppercase; color: #64748b;">Detected At</span>
                <div style="font-size: 13px; color: #f8fafc;">${new Date(incident.startedAt).toUTCString()}</div>
              </div>
            </div>
            <div style="text-align: center; margin-top: 24px;">
              <a href="${process.env.CLIENT_URL || 'http://localhost:5173'}" style="display: inline-block; background-color: #3b82f6; color: #ffffff; text-decoration: none; padding: 10px 22px; border-radius: 6px; font-weight: 600; font-size: 14px;">
                Open DeltaPing Dashboard
              </a>
            </div>
          </div>
          <div style="background-color: #0e131d; padding: 12px 24px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #1c2436;">
            DeltaPing Uptime &amp; Keep-Alive Engine
          </div>
        </div>
      </div>
    `;

    try {
      await this.dispatchEmail({ to: user.email, subject, html });
    } catch (err) {
      console.error(`[Email Alert] Failed to send incident opened email: ${err.message}`);
    }
  }

  async sendIncidentResolved(user, monitor, incident) {
    if (!user?.email || user.emailAlertsEnabled === false) return;

    const downtimeStr = this.formatDuration(incident.durationSeconds);
    const subject = `[DeltaPing] Resolved: "${monitor.name}" is back UP`;
    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #090c12; color: #f8fafc; padding: 32px 16px;">
        <div style="max-width: 560px; margin: 0 auto; background-color: #131926; border: 1px solid #10b981; border-radius: 12px; overflow: hidden;">
          <div style="background-color: #10b981; color: #ffffff; padding: 16px 24px; font-weight: 700; font-size: 16px;">
            Incident Resolved: Service Operational
          </div>
          <div style="padding: 24px;">
            <p style="font-size: 15px; color: #94a3b8; margin-top: 0;">
              Hello ${user.name || 'Developer'},
            </p>
            <p style="font-size: 15px; color: #f8fafc; line-height: 1.5;">
              <strong>${monitor.name}</strong> has recovered and is responding normally.
            </p>
            <div style="background-color: #0e131d; border: 1px solid #1c2436; border-radius: 8px; padding: 16px; margin: 20px 0;">
              <div style="margin-bottom: 10px;">
                <span style="font-size: 11px; text-transform: uppercase; color: #64748b;">Target URL</span>
                <div style="font-family: monospace; font-size: 13px; color: #38bdf8; word-break: break-all;">${monitor.url}</div>
              </div>
              <div style="margin-bottom: 10px;">
                <span style="font-size: 11px; text-transform: uppercase; color: #64748b;">Total Downtime</span>
                <div style="font-size: 14px; color: #10b981; font-weight: 700;">${downtimeStr}</div>
              </div>
              <div>
                <span style="font-size: 11px; text-transform: uppercase; color: #64748b;">Recovered At</span>
                <div style="font-size: 13px; color: #f8fafc;">${new Date(incident.resolvedAt || Date.now()).toUTCString()}</div>
              </div>
            </div>
            <div style="text-align: center; margin-top: 24px;">
              <a href="${process.env.CLIENT_URL || 'http://localhost:5173'}" style="display: inline-block; background-color: #10b981; color: #ffffff; text-decoration: none; padding: 10px 22px; border-radius: 6px; font-weight: 600; font-size: 14px;">
                View Monitor Telemetry
              </a>
            </div>
          </div>
          <div style="background-color: #0e131d; padding: 12px 24px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #1c2436;">
            DeltaPing Uptime &amp; Keep-Alive Engine
          </div>
        </div>
      </div>
    `;

    try {
      await this.dispatchEmail({ to: user.email, subject, html });
    } catch (err) {
      console.error(`[Email Alert] Failed to send recovery email: ${err.message}`);
    }
  }

  async sendTestEmail(targetEmail, userName) {
    const subject = '[DeltaPing] Test Alert Notification';
    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #090c12; color: #f8fafc; padding: 32px 16px;">
        <div style="max-width: 540px; margin: 0 auto; background-color: #131926; border: 1px solid #3b82f6; border-radius: 12px; overflow: hidden;">
          <div style="background-color: #3b82f6; color: #ffffff; padding: 16px 24px; font-weight: 700; font-size: 16px;">
            DeltaPing Email Verification
          </div>
          <div style="padding: 24px;">
            <p style="font-size: 15px; color: #f8fafc; margin-top: 0;">
              Hello ${userName || 'Developer'},
            </p>
            <p style="font-size: 14px; color: #94a3b8; line-height: 1.6;">
              Your Resend incident email pipeline is configured and working properly. Outage and recovery alerts will be delivered directly to <strong>${targetEmail}</strong>.
            </p>
          </div>
        </div>
      </div>
    `;
    return this.dispatchEmail({ to: targetEmail, subject, html });
  }
}

export const emailAlertService = new EmailAlertService();
