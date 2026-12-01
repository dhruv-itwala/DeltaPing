import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { CheckCircle2, AlertTriangle, ArrowLeft, Zap } from 'lucide-react';
import StatusBadge from '../components/StatusBadge.jsx';
import UptimeStrip from '../components/UptimeStrip.jsx';
import styles from './PublicStatusView.module.css';

export default function PublicStatusView({ slug, onBack }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios
      .get(`/api/status-pages/public/${slug}`)
      .then((res) => setData(res.data))
      .catch((err) => setError(err.response?.data?.message || 'Status page not found'))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <div className={styles.pageWrap}>
        <div style={{ textAlign: 'center', padding: '80px', color: 'var(--color-text-secondary)' }}>
          Loading status telemetry...
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className={styles.pageWrap}>
        <div style={{ textAlign: 'center', padding: '80px' }}>
          <h1 style={{ marginBottom: '12px' }}>Status Page Unavailable</h1>
          <p style={{ color: 'var(--color-text-secondary)', marginBottom: '20px' }}>{error}</p>
          {onBack && (
            <button type="button" className={styles.btnBack} onClick={onBack}>
              <ArrowLeft size={14} />
              <span>Return to Dashboard</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const isOperational = data.overallStatus === 'OPERATIONAL';

  return (
    <div className={styles.pageWrap}>
      <header className={styles.topHeader}>
        <div className={styles.brandGroup}>
          <div className={styles.brandIcon}>
            <Zap size={18} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.375rem', fontWeight: 700 }}>{data.title}</h1>
            {data.description && (
              <p style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
                {data.description}
              </p>
            )}
          </div>
        </div>

        {onBack && (
          <button type="button" className={styles.btnBack} onClick={onBack}>
            <ArrowLeft size={14} />
            <span>Back to Workspace</span>
          </button>
        )}
      </header>

      <div className={isOperational ? styles.bannerOperational : styles.bannerOutage}>
        <div className={styles.bannerLeft}>
          {isOperational ? (
            <CheckCircle2 size={22} style={{ color: 'var(--color-status-up)' }} />
          ) : (
            <AlertTriangle size={22} style={{ color: 'var(--color-status-down)' }} />
          )}
          <span style={{ fontWeight: 700, fontSize: '1.0625rem' }}>
            {isOperational ? 'All Systems Operational' : 'Partial Service Disruption'}
          </span>
        </div>
        <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
          Updated {new Date(data.updatedAt).toLocaleTimeString()}
        </span>
      </div>

      <div className={styles.serviceList}>
        {data.monitors.map((m) => (
          <div key={m._id} className={styles.serviceCard}>
            <div className={styles.serviceTop}>
              <div>
                <div style={{ fontWeight: 600, fontSize: '1rem' }}>{m.name}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>
                  {m.lastLatencyMs ? `${m.lastLatencyMs} ms response` : 'Monitored endpoint'}
                </div>
              </div>
              <StatusBadge status={m.status} />
            </div>
            <UptimeStrip heartbeats={m.recentHeartbeats || []} slots={30} size="lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

