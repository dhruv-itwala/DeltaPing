import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  Mail,
  Bell,
  Plus,
  Send,
  Trash2,
  CheckCircle2,
  PauseCircle,
  Clock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import styles from './AlertsPage.module.css';

export default function AlertsPage() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [emailAddress, setEmailAddress] = useState('');
  const [creating, setCreating] = useState(false);
  const [testingPrimary, setTestingPrimary] = useState(false);
  const [testingId, setTestingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchChannels = async () => {
    try {
      const token = localStorage.getItem('authToken');
      const res = await axios.get('/api/alerts', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setChannels((res.data.channels || []).filter((c) => c.type === 'email'));
    } catch (err) {
      console.error('Error loading alert channels:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchChannels();
  }, []);

  const toggleEmailAlerts = async () => {
    try {
      const token = localStorage.getItem('authToken');
      const nextState = !(user?.emailAlertsEnabled ?? true);
      const res = await axios.patch(
        '/api/auth/preferences',
        { emailAlertsEnabled: nextState },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setUser(res.data.user);
      toast.success(
        nextState ? 'Email alerts enabled' : 'Email alerts paused',
        `Incident notifications to ${user?.email} are ${nextState ? 'active' : 'muted'}.`
      );
    } catch (err) {
      toast.error('Update failed', err.response?.data?.message || err.message);
    }
  };

  const handleTestPrimaryEmail = async () => {
    setTestingPrimary(true);
    try {
      const token = localStorage.getItem('authToken');
      const res = await axios.post(
        '/api/alerts/test-email',
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.data.simulated) {
        toast.info('Test email simulated', res.data.message);
      } else {
        toast.success('Test email dispatched', res.data.message);
      }
    } catch (err) {
      toast.error('Email test failed', err.response?.data?.message || err.message);
    } finally {
      setTestingPrimary(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const token = localStorage.getItem('authToken');
      await axios.post(
        '/api/alerts',
        { name, type: 'email', config: { emailAddress } },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success('Email recipient added', `"${emailAddress}" will receive incident alerts.`);
      setName('');
      setEmailAddress('');
      fetchChannels();
    } catch (err) {
      toast.error('Failed to add recipient', err.response?.data?.message || err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleTest = async (ch) => {
    setTestingId(ch._id);
    try {
      const token = localStorage.getItem('authToken');
      const res = await axios.post(
        `/api/alerts/${ch._id}/test`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success('Test alert sent', res.data.message);
    } catch (err) {
      toast.error('Test failed', err.response?.data?.message || err.message);
    } finally {
      setTestingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const token = localStorage.getItem('authToken');
      await axios.delete(`/api/alerts/${deleteTarget._id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success('Recipient removed', `"${deleteTarget.name}" has been deleted.`);
      setDeleteTarget(null);
      fetchChannels();
    } catch (err) {
      toast.error('Delete failed', err.response?.data?.message || err.message);
    }
  };

  return (
    <div className={styles.pageWrap}>
      <div className={styles.topGrid}>
        {/* Primary Resend Email Card */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div className={styles.cardTitle}>
              <Mail size={18} style={{ color: 'var(--color-primary)' }} />
              <span>Primary Incident Email (Resend)</span>
            </div>
            {user?.emailAlertsEnabled !== false ? (
              <span className={styles.badgeEnabled}>
                <CheckCircle2 size={12} />
                <span>Active</span>
              </span>
            ) : (
              <span className={styles.badgeDisabled}>
                <PauseCircle size={12} />
                <span>Muted</span>
              </span>
            )}
          </div>

          <p className={styles.cardDesc}>
            DeltaPing dispatches HTML outage and recovery emails automatically via Resend whenever
            a monitor fails consecutive checks or recovers.
          </p>

          <div className={styles.emailStatusBox}>
            <div>
              <div className={styles.emailAddr}>{user?.email}</div>
              <div className={styles.emailMeta}>Primary Google account address</div>
            </div>
            <div className={styles.actionRow}>
              <button
                type="button"
                className={styles.btnSmall}
                disabled={testingPrimary}
                onClick={handleTestPrimaryEmail}
              >
                <Send size={13} />
                <span>{testingPrimary ? 'Sending...' : 'Test Email'}</span>
              </button>
              <button type="button" className={styles.btnSmall} onClick={toggleEmailAlerts}>
                {user?.emailAlertsEnabled !== false ? 'Mute' : 'Enable'}
              </button>
            </div>
          </div>
        </div>

        {/* Add Additional Email Recipient */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div className={styles.cardTitle}>
              <Plus size={18} style={{ color: 'var(--color-status-keepalive)' }} />
              <span>Add Team Email Recipient</span>
            </div>
          </div>

          <p className={styles.cardDesc}>
            Route outage and recovery email notifications to additional team inboxes alongside your
            primary email.
          </p>

          <form onSubmit={handleCreate}>
            <div className={styles.formGrid}>
              <div className={styles.formGroup}>
                <label htmlFor="ch-name" className={styles.label}>
                  Recipient Label
                </label>
                <input
                  id="ch-name"
                  type="text"
                  className={styles.input}
                  placeholder="e.g. On-Call DevOps"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className={styles.formGroup}>
                <label htmlFor="ch-email" className={styles.label}>
                  Email Address
                </label>
                <input
                  id="ch-email"
                  type="email"
                  className={styles.input}
                  placeholder="alerts@yourdomain.com"
                  value={emailAddress}
                  onChange={(e) => setEmailAddress(e.target.value)}
                  required
                />
              </div>
            </div>

            <button type="submit" className={styles.btnPrimary} disabled={creating}>
              <Plus size={15} />
              <span>{creating ? 'Adding...' : 'Add Email Recipient'}</span>
            </button>
          </form>
        </div>
      </div>

      {/* Additional Email Recipients Table */}
      <div className={styles.channelsTableCard}>
        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
            Loading email recipients...
          </div>
        ) : channels.length === 0 ? (
          <div style={{ padding: '48px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
            <Bell size={28} style={{ marginBottom: '12px', color: 'var(--color-text-muted)' }} />
            <div style={{ fontWeight: 600, color: 'var(--color-text-primary)', marginBottom: '4px' }}>
              No extra email recipients configured
            </div>
            <div style={{ fontSize: '0.875rem' }}>
              Your primary address ({user?.email}) already receives all Resend outage alerts.
            </div>
          </div>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Recipient Label</th>
                <th>Channel</th>
                <th>Email Address</th>
                <th>Added</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {channels.map((ch) => (
                <tr key={ch._id}>
                  <td style={{ fontWeight: 600 }}>{ch.name}</td>
                  <td>
                    <span className={styles.typePill}>Email</span>
                  </td>
                  <td
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.8125rem',
                      color: 'var(--color-text-secondary)',
                    }}
                  >
                    {ch.config?.emailAddress}
                  </td>
                  <td style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
                    {new Date(ch.createdAt).toLocaleDateString()}
                  </td>
                  <td>
                    <div className={styles.actionRow}>
                      <button
                        type="button"
                        className={styles.btnSmall}
                        disabled={testingId === ch._id}
                        onClick={() => handleTest(ch)}
                      >
                        <Send size={13} />
                        <span>{testingId === ch._id ? 'Sending...' : 'Test'}</span>
                      </button>
                      <button
                        type="button"
                        className={`${styles.btnSmall} ${styles.btnDanger}`}
                        onClick={() => setDeleteTarget(ch)}
                        aria-label={`Delete ${ch.name}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Hold notice for Discord/Slack/Telegram */}
      <div
        className={styles.card}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Clock size={18} style={{ color: 'var(--color-text-muted)' }} />
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.9375rem' }}>
              Discord, Slack &amp; Telegram Integrations
            </div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
              Currently on hold while email alerting via Resend is active.
            </div>
          </div>
        </div>
        <span className={styles.badgeDisabled}>On Hold</span>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Email Recipient"
        message={`Remove "${deleteTarget?.config?.emailAddress || deleteTarget?.name}" from incident email alerts?`}
        confirmLabel="Remove"
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
