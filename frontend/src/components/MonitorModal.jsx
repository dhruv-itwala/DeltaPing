import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { X, Zap, Activity, Clock, AlertCircle, Check } from 'lucide-react';
import { useToast } from '../context/ToastContext.jsx';
import styles from './MonitorModal.module.css';

const INTERVAL_PRESETS = [
  { label: '1 min', seconds: 60 },
  { label: '5 min', seconds: 300 },
  { label: '10 min', seconds: 600 },
  { label: '14 min (Render)', seconds: 840 },
  { label: '30 min', seconds: 1800 },
  { label: '60 min', seconds: 3600 },
];

export default function MonitorModal({ monitor = null, onClose, onSaved }) {
  const toast = useToast();
  const isEditing = Boolean(monitor);

  const [name, setName] = useState(monitor?.name || '');
  const [url, setUrl] = useState(monitor?.url || '');
  const [interval, setIntervalVal] = useState(monitor?.interval || 840);
  const [method, setMethod] = useState(monitor?.method || 'HEAD');
  const [timeout, setTimeoutVal] = useState(monitor?.timeout || 45000);
  const [isKeepAlive, setIsKeepAlive] = useState(monitor?.isKeepAlive ?? true);
  const [keyword, setKeyword] = useState(monitor?.keyword || '');
  const [activeHoursEnabled, setActiveHoursEnabled] = useState(monitor?.activeHours?.enabled || false);
  const [startHour, setStartHour] = useState(monitor?.activeHours?.startHour ?? 8);
  const [endHour, setEndHour] = useState(monitor?.activeHours?.endHour ?? 23);
  const [timezone] = useState(
    monitor?.activeHours?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [loading, onClose]);

  const applyRenderPreset = () => {
    setIntervalVal(840);
    setMethod('HEAD');
    setTimeoutVal(45000);
    setIsKeepAlive(true);
    if (!name && url) {
      try {
        const host = new URL(url.startsWith('http') ? url : `https://${url}`).hostname;
        setName(`Render: ${host.split('.')[0]}`);
      } catch {
        setName('Render Web Service');
      }
    }
    toast.info('Render preset applied', 'Configured 14m interval, HEAD method, and 45s cold-boot tolerance.');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const token = localStorage.getItem('authToken');
      const payload = {
        name,
        url,
        interval: Number(interval),
        method,
        timeout: Number(timeout),
        isKeepAlive,
        keyword: keyword || null,
        activeHours: {
          enabled: activeHoursEnabled,
          startHour: Number(startHour),
          endHour: Number(endHour),
          timezone,
        },
      };

      if (isEditing) {
        await axios.put(`/api/monitors/${monitor._id}`, payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
        toast.success('Monitor updated', `"${name}" schedule has been refreshed.`);
      } else {
        await axios.post('/api/monitors', payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
        toast.success('Monitor created', `"${name}" is now active in the probe pool.`);
      }

      setLoading(false);
      onSaved();
    } catch (err) {
      setLoading(false);
      setError(err.response?.data?.message || 'Failed to save monitor');
    }
  };

  return (
    <div
      className={styles.overlay}
      onClick={(e) => e.target === e.currentTarget && !loading && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="monitor-modal-title"
    >
      <div className={styles.modal}>
        <div className={styles.modalHeader}>
          <div className={styles.titleGroup}>
            <div className={styles.titleIcon}>
              <Activity size={18} />
            </div>
            <div>
              <h2 id="monitor-modal-title" className={styles.modalTitle}>
                {isEditing ? 'Edit Monitor Configuration' : 'Add New Monitor'}
              </h2>
              <p className={styles.modalSubtitle}>
                Configure endpoint checks and anti-sleep keep-alive intervals.
              </p>
            </div>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <div className={styles.presetBanner}>
          <div className={styles.presetInfo}>
            <Zap size={16} className={styles.presetIcon} />
            <div>
              <strong>Render Anti-Sleep Engine</strong>
              <div className={styles.presetDesc}>
                Tunes 14m interval, lightweight HEAD request, and 45s cold-boot timeout.
              </div>
            </div>
          </div>
          <button type="button" className={styles.presetBtn} onClick={applyRenderPreset}>
            <Zap size={13} />
            <span>Apply Preset</span>
          </button>
        </div>

        {error && (
          <div className={styles.errorBox}>
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className={styles.grid2}>
            <div className={styles.formGroup}>
              <label htmlFor="mon-name" className={styles.label}>
                Friendly Name
              </label>
              <input
                id="mon-name"
                type="text"
                className={styles.input}
                placeholder="e.g. Render API Backend"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="mon-url" className={styles.label}>
                Target URL
              </label>
              <input
                id="mon-url"
                type="text"
                className={styles.input}
                placeholder="https://my-app.onrender.com/health"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                required
              />
            </div>
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>Check Interval</label>
            <div className={styles.intervalPills}>
              {INTERVAL_PRESETS.map((p) => (
                <button
                  type="button"
                  key={p.seconds}
                  className={`${styles.intervalPill} ${
                    interval === p.seconds ? styles.intervalPillActive : ''
                  }`}
                  onClick={() => setIntervalVal(p.seconds)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.grid2}>
            <div className={styles.formGroup}>
              <label htmlFor="mon-method" className={styles.label}>
                HTTP Method
              </label>
              <select
                id="mon-method"
                className={styles.select}
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              >
                <option value="HEAD">HEAD (Minimal Bandwidth)</option>
                <option value="GET">GET (Standard Request)</option>
                <option value="POST">POST (Webhook / API)</option>
              </select>
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="mon-timeout" className={styles.label}>
                Request Timeout (ms)
              </label>
              <input
                id="mon-timeout"
                type="number"
                min={3000}
                max={60000}
                step={1000}
                className={styles.input}
                value={timeout}
                onChange={(e) => setTimeoutVal(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="mon-keyword" className={styles.label}>
              Response Keyword Validation (Optional, requires GET/POST)
            </label>
            <input
              id="mon-keyword"
              type="text"
              className={styles.input}
              placeholder="Expected string in body (e.g. Operational)"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </div>

          <div className={styles.toggleCard}>
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={isKeepAlive}
                onChange={(e) => setIsKeepAlive(e.target.checked)}
              />
              <span>Mark as Keep-Alive Anti-Sleep Monitor</span>
            </label>
            <div className={styles.checkboxHint}>
              Flags responses slower than 18s as container cold-boots instead of downtime.
            </div>
          </div>

          <div className={styles.toggleCard}>
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={activeHoursEnabled}
                onChange={(e) => setActiveHoursEnabled(e.target.checked)}
              />
              <span>Daytime Active Hours Only</span>
            </label>
            <div className={styles.checkboxHint}>
              Preserves Render free 750h monthly allowance by pausing pings overnight.
            </div>

            {activeHoursEnabled && (
              <div className={styles.activeHoursBox}>
                <div className={styles.grid2}>
                  <div>
                    <label className={styles.label}>Wake-up Hour</label>
                    <select
                      className={styles.select}
                      value={startHour}
                      onChange={(e) => setStartHour(e.target.value)}
                    >
                      {[...Array(24).keys()].map((h) => (
                        <option key={h} value={h}>
                          {h.toString().padStart(2, '0')}:00
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={styles.label}>Sleep Hour</label>
                    <select
                      className={styles.select}
                      value={endHour}
                      onChange={(e) => setEndHour(e.target.value)}
                    >
                      {[...Array(24).keys()].map((h) => (
                        <option key={h} value={h}>
                          {h.toString().padStart(2, '0')}:00
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className={styles.timezoneMeta}>
                  <Clock size={13} />
                  <span>Timezone: {timezone}</span>
                </div>
              </div>
            )}
          </div>

          <div className={styles.footer}>
            <button type="button" className={styles.btnSecondary} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.btnPrimary} disabled={loading}>
              <Check size={16} />
              <span>
                {loading
                  ? 'Saving...'
                  : isEditing
                  ? 'Save Changes'
                  : 'Create Monitor'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
