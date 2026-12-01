import React, { useState } from 'react';
import axios from 'axios';
import { User, Server, Save, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import styles from './SettingsPage.module.css';

export default function SettingsPage({ monitorCount = 0, backendHealth }) {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user?.name || '');
  const [emailAlerts, setEmailAlerts] = useState(user?.emailAlertsEnabled ?? true);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const token = localStorage.getItem('authToken');
      const res = await axios.patch(
        '/api/auth/preferences',
        { name, emailAlertsEnabled: emailAlerts },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setUser(res.data.user);
      toast.success('Settings saved', 'Your profile preferences have been updated.');
    } catch (err) {
      toast.error('Failed to save', err.response?.data?.message || err.message);
    } finally {
      setSaving(false);
    }
  };

  const maxMonitors = user?.maxMonitors || 20;
  const quotaPct = Math.min(100, Math.round((monitorCount / maxMonitors) * 100));

  return (
    <div className={styles.pageWrap}>
      <div className={styles.card}>
        <div className={styles.cardTitle}>
          <User size={18} style={{ color: 'var(--color-primary)' }} />
          <span>Account & Alert Preferences</span>
        </div>

        <form onSubmit={handleSave}>
          <div className={styles.formGroup}>
            <label htmlFor="set-name" className={styles.label}>
              Display Name
            </label>
            <input
              id="set-name"
              type="text"
              className={styles.input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="set-email" className={styles.label}>
              Account Email
            </label>
            <input
              id="set-email"
              type="email"
              className={styles.input}
              value={user?.email || ''}
              disabled
            />
          </div>

          <div className={styles.toggleRow}>
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>
                Incident Email Notifications
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                Receive Resend email alerts when monitors go down or recover.
              </div>
            </div>
            <input
              type="checkbox"
              checked={emailAlerts}
              onChange={(e) => setEmailAlerts(e.target.checked)}
              style={{ width: '18px', height: '18px', accentColor: 'var(--color-primary)' }}
              aria-label="Enable incident email notifications"
            />
          </div>

          <button type="submit" className={styles.btnPrimary} disabled={saving}>
            <Save size={15} />
            <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
          </button>
        </form>
      </div>

      <div className={styles.card}>
        <div className={styles.cardTitle}>
          <Server size={18} style={{ color: 'var(--color-status-keepalive)' }} />
          <span>Workspace Quota & Keep-Alive Engine</span>
        </div>

        <div style={{ marginBottom: 'var(--space-6)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem' }}>
            <span style={{ color: 'var(--color-text-secondary)' }}>Monitor Allowance</span>
            <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
              {monitorCount} / {maxMonitors} monitors
            </strong>
          </div>
          <div className={styles.quotaTrack}>
            <div className={styles.quotaFill} style={{ width: `${quotaPct}%` }} />
          </div>
        </div>

        <div className={styles.infoGrid}>
          <div className={styles.infoRow}>
            <span style={{ color: 'var(--color-text-secondary)' }}>Role</span>
            <strong style={{ textTransform: 'uppercase', fontSize: '0.75rem' }}>
              {user?.role || 'user'}
            </strong>
          </div>
          <div className={styles.infoRow}>
            <span style={{ color: 'var(--color-text-secondary)' }}>Backend Engine</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--color-status-up)', fontWeight: 600 }}>
              <CheckCircle2 size={14} />
              <span>{backendHealth ? 'Operational' : 'Standby'}</span>
            </span>
          </div>
          <div className={styles.infoRow}>
            <span style={{ color: 'var(--color-text-secondary)' }}>Render Self-Keep-Alive</span>
            <strong>12m interval (/api/health)</strong>
          </div>
          <div className={styles.infoRow}>
            <span style={{ color: 'var(--color-text-secondary)' }}>Heartbeat Retention</span>
            <strong>30 Days (MongoDB TTL)</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

