import AlertChannel from '../models/AlertChannel.js';
import { emailAlertService } from '../services/emailAlertService.js';

/**
 * Get all alert channels for logged-in user
 * GET /api/alerts
 */
export const getAlertChannels = async (req, res) => {
  try {
    const channels = await AlertChannel.find({ userId: req.user._id }).sort({ createdAt: -1 });
    res.json({ channels });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Send test email to primary account email via Resend
 * POST /api/alerts/test-email
 */
export const sendPrimaryTestEmail = async (req, res) => {
  try {
    const result = await emailAlertService.sendTestEmail(req.user.email, req.user.name);
    res.json({
      success: true,
      simulated: result.simulated,
      message: result.simulated
        ? `Simulated test email logged (set RESEND_API_KEY in backend/.env for live delivery to ${req.user.email})`
        : `Test email dispatched to ${req.user.email}`,
    });
  } catch (error) {
    res.status(500).json({ message: `Email test failed: ${error.message}` });
  }
};

/**
 * Create a new alert channel
 * POST /api/alerts
 */
export const createAlertChannel = async (req, res) => {
  try {
    const { name, type, config } = req.body;
    if (!name || !type) {
      return res.status(400).json({ message: 'Channel name and type are required' });
    }

    const channel = await AlertChannel.create({
      userId: req.user._id,
      name: name.trim(),
      type,
      config: config || {},
      isActive: true,
    });

    res.status(201).json({ message: 'Alert channel created', channel });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Toggle channel active state
 * PATCH /api/alerts/:id/toggle
 */
export const toggleAlertChannel = async (req, res) => {
  try {
    const channel = await AlertChannel.findOne({ _id: req.params.id, userId: req.user._id });
    if (!channel) return res.status(404).json({ message: 'Alert channel not found' });

    channel.isActive = !channel.isActive;
    await channel.save();
    res.json({ message: `Channel ${channel.isActive ? 'enabled' : 'paused'}`, channel });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Send test alert to channel
 * POST /api/alerts/:id/test
 */
export const testAlertChannel = async (req, res) => {
  try {
    const channel = await AlertChannel.findOne({ _id: req.params.id, userId: req.user._id });
    if (!channel) return res.status(404).json({ message: 'Alert channel not found' });

    if (channel.type === 'email' && channel.config?.emailAddress) {
      const result = await emailAlertService.sendTestEmail(channel.config.emailAddress, req.user.name);
      return res.json({
        success: true,
        message: result.simulated
          ? `Simulated test email logged for ${channel.config.emailAddress}`
          : `Test email dispatched to ${channel.config.emailAddress}`,
      });
    }

    if ((channel.type === 'discord' || channel.type === 'slack' || channel.type === 'webhook') && channel.config?.webhookUrl) {
      const payload =
        channel.type === 'discord'
          ? {
              embeds: [
                {
                  title: 'DeltaPing Test Notification',
                  description: `Webhook channel "${channel.name}" is connected and ready.`,
                  color: 3447003,
                  timestamp: new Date().toISOString(),
                },
              ],
            }
          : {
              text: `[DeltaPing] Test alert delivered to "${channel.name}" successfully.`,
            };

      const resp = await fetch(channel.config.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      });

      if (!resp.ok) {
        return res.status(400).json({ message: `Webhook returned HTTP ${resp.status}` });
      }
    } else if (channel.type === 'telegram' && channel.config?.botToken && channel.config?.chatId) {
      const tgUrl = `https://api.telegram.org/bot${channel.config.botToken}/sendMessage`;
      const resp = await fetch(tgUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: channel.config.chatId,
          text: `DeltaPing Test Alert: Channel "${channel.name}" is connected.`,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) {
        return res.status(400).json({ message: `Telegram API returned HTTP ${resp.status}` });
      }
    }

    res.json({ success: true, message: `Test notification dispatched to "${channel.name}"` });
  } catch (error) {
    res.status(500).json({ message: `Test failed: ${error.message}` });
  }
};

/**
 * Delete alert channel
 * DELETE /api/alerts/:id
 */
export const deleteAlertChannel = async (req, res) => {
  try {
    const channel = await AlertChannel.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!channel) return res.status(404).json({ message: 'Alert channel not found' });
    res.json({ message: 'Alert channel deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
