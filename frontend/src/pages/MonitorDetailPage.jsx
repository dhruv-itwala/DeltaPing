import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  ArrowLeft,
  Zap,
  Pause,
  Play,
  Edit3,
  Trash2,
  ExternalLink,
  AlertTriangle,
  HeartPulse,
  ShieldCheck,
  Activity,
  Wrench,
  Download,
  Calendar,
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge.jsx';
import UptimeStrip from '../components/UptimeStrip.jsx';
import MonitorModal from '../components/MonitorModal.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useToast } from '../context/ToastContext.jsx';
import styles from './MonitorDetailPage.module.css';

export default function MonitorDetailPage({ monitorId, onBack, lastMonitorEvent }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pinging, setPinging] = useState(false);
  const [maintSaving, setMaintSaving] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchDetail = useCallback(async () => {
    try {
      const token = localStorage.getItem('authToken');
      const res = await axios.get(`/api/monitors/${monitorId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setData(res.data);
    } catch (err) {
      console.error('Error fetching monitor details:', err.message);
    } finally {
      setLoading(false);
    }
  }, [monitorId]);

  useEffect(() => {
    fetchDetail();
    const interval = setInterval(fetchDetail, 20000);
    return () => clearInterval(interval);
  }, [fetchDetail]);

  useEffect(() => {
    if (!lastMonitorEvent || lastMonitorEvent.monitorId !== monitorId) return;
    setData((prev) => {
      if (!prev?.monitor) return prev;
      const isNewCheck =
        lastMonitorEvent.lastCheckedAt &&
        lastMonitorEvent.lastCheckedAt !== prev.monitor.lastCheckedAt;
      const nextHeartbeats = isNewCheck
        ? [
            ...(prev.heartbeats || []),
            {
              _id: `sse-${lastMonitorEvent._ts}`,
              status: lastMonitorEvent.status,
              latencyMs: lastMonitorEvent.latencyMs,
              statusCode: lastMonitorEvent.statusCode,
              isColdBoot: lastMonitorEvent.isColdBoot,
              createdAt: lastMonitorEvent.lastCheckedAt,
            },
          ].slice(-50)
        : prev.heartbeats;

      return {
        ...prev,
        monitor: {
          ...prev.monitor,
          status: lastMonitorEvent.status ?? prev.monitor.status,
          lastLatencyMs: lastMonitorEvent.latencyMs ?? prev.monitor.lastLatencyMs,
          lastStatusCode: lastMonitorEvent.statusCode ?? prev.monitor.lastStatusCode,
          lastColdBootDetected:
            lastMonitorEvent.isColdBoot ?? prev.monitor.lastColdBootDetected,
          uptime24h: lastMonitorEvent.uptime24h ?? prev.monitor.uptime24h,
          maintenanceUntil:
            lastMonitorEvent.maintenanceUntil !== undefined
              ? lastMonitorEvent.maintenanceUntil
              : prev.monitor.maintenanceUntil,
          lastCheckedAt: lastMonitorEvent.lastCheckedAt ?? prev.monitor.lastCheckedAt,
        },
        heartbeats: nextHeartbeats,
      };
    });
  }, [lastMonitorEvent, monitorId]);

  const handleTestPing = async () => {
    setPinging(true);
    try {
      const token = localStorage.getItem('authToken');
      const res = await axios.post(
        `/api/monitors/${monitorId}/test`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const d = res.data;
      if (d.isColdBoot) {
        toast.warning('Cold boot wakeup', `Woke up in ${d.latencyMs}ms (HTTP ${d.statusCode}).`);
      } else if (d.status === 'UP') {
        toast.success(`Ping OK (${d.latencyMs}ms)`, `Returned HTTP ${d.statusCode}.`);
      } else {
        toast.error(`Ping failed (${d.status})`, d.errorMessage || 'Endpoint unreachable.');
      }
      fetchDetail();
    } catch (err) {
      toast.error('Test ping failed', err.response?.data?.message || err.message);
    } finally {
      setPinging(false);
    }
  };

  const handleToggle = async () => {
    try {
      const token = localStorage.getItem('authToken');
      const res = await axios.patch(
        `/api/monitors/${monitorId}/toggle`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.info(
        res.data.status === 'PAUSED' ? 'Monitor paused' : 'Monitor resumed',
        `Status updated to ${res.data.status}.`
      );
      fetchDetail();
    } catch (err) {
      toast.error('Toggle failed', err.response?.data?.message || err.message);
    }
  };

  const handleMaintenance = async (minutes) => {
    setMaintSaving(true);
    try {
      const token = localStorage.getItem('authToken');
      const res = await axios.post(
        `/api/monitors/${monitorId}/maintenance`,
        { minutes },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.info(
        minutes > 0 ? 'Maintenance window started' : 'Maintenance mode ended',
        res.data.message
      );
      fetchDetail();
    } catch (err) {
      toast.error('Maintenance update failed', err.response?.data?.message || err.message);
    } finally {
      setMaintSaving(false);
    }
  };

  const handleExportCsv = () => {
    if (!data?.monitor) return;
    const rows = [
      ['timestamp_iso', 'status', 'status_code', 'latency_ms', 'cold_boot', 'error_message'].join(','),
      ...(data.heartbeats || []).map((hb) =>
        [
          new Date(hb.createdAt).toISOString(),
          hb.status || '',
          hb.statusCode ?? '',
          hb.latencyMs ?? '',
          hb.isColdBoot ? 'true' : 'false',
          `"${String(hb.errorMessage || '').replace(/"/g, '""')}"`,
        ].join(',')
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const safeName = (data.monitor.name || 'monitor').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.href = URL.createObjectURL(blob);
    link.download = `${safeName}-heartbeats.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    toast.success('CSV exported', `Downloaded ${(data.heartbeats || []).length} heartbeat rows.`);
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const token = localStorage.getItem('authToken');
      await axios.delete(`/api/monitors/${monitorId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success('Monitor deleted', 'Removed monitor and all telemetry logs.');
      onBack();
    } catch (err) {
      toast.error('Delete failed', err.response?.data?.message || err.message);
      setDeleting(false);
    }
  };

  if (loading || !data) {
    return (
      <div className={styles.pageWrap}>
        <div style={{ padding: '48px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
          Loading monitor telemetry...
        </div>
      </div>
    );
  }

  const { monitor, heartbeats = [], incidents = [], dailyUptime = [] } = data;
  const inMaintenance = monitor.maintenanceUntil && new Date(monitor.maintenanceUntil) > new Date();
  const isNonHttp = ['tcp', 'dns'].includes(monitor.type);

  const chartData = heartbeats.map((h) => ({
    time: new Date(h.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    latency: h.latencyMs,
    status: h.status,
    isColdBoot: h.isColdBoot,
    code: h.statusCode,
  }));

  const latencies = heartbeats.map((h) => h.latencyMs).filter((v) => typeof v === 'number');
  const avgLatency = latencies.length
    ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
    : 0;
  const minLatency = latencies.length ? Math.min(...latencies) : 0;
  const maxLatency = latencies.length ? Math.max(...latencies) : 0;
  const upCount = heartbeats.filter((h) => h.status === 'UP').length;
  const uptimePct = heartbeats.length ? Math.round((upCount / heartbeats.length) * 1000) / 10 : 100;

  return (
    <div className={styles.pageWrap}>
      <div className={styles.topBar}>
        <button type="button" className={styles.btnBack} onClick={onBack}>
          <ArrowLeft size={15} />
          <span>Back to Monitors</span>
        </button>
      </div>

      {/* Header Card */}
      <div className={styles.headerCard}>
        <div className={styles.headerInfo}>
          <div className={styles.titleRow}>
            <h1>{monitor.name}</h1>
            <StatusBadge
              status={monitor.status}
              isColdBoot={monitor.lastColdBootDetected}
              maintenanceUntil={monitor.maintenanceUntil}
            />
          </div>
          {isNonHttp ? (
            <div className={styles.urlLink}>
              <span>
                {monitor.type === 'tcp'
                  ? `tcp://${monitor.url}:${monitor.port}`
                  : `dns://${monitor.url} (${monitor.dnsRecordType || 'A'})`}
              </span>
            </div>
          ) : (
            <a
              href={monitor.url}
              target="_blank"
              rel="noreferrer"
              className={styles.urlLink}
            >
              <span>{monitor.url}</span>
              <ExternalLink size={13} />
            </a>
          )}
        </div>

        <div className={styles.actionsRow}>
          <button
            type="button"
            className={`${styles.btnAction} ${styles.btnPrimaryAction}`}
            disabled={pinging}
            onClick={handleTestPing}
          >
            <Zap size={14} />
            <span>{pinging ? 'Pinging...' : 'Ping Now'}</span>
          </button>
          <button
            type="button"
            className={styles.btnAction}
            onClick={handleExportCsv}
            disabled={heartbeats.length === 0}
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button type="button" className={styles.btnAction} onClick={() => setShowEditModal(true)}>
            <Edit3 size={14} />
            <span>Edit</span>
          </button>
          <button type="button" className={styles.btnAction} onClick={handleToggle}>
            {monitor.status === 'PAUSED' ? <Play size={14} /> : <Pause size={14} />}
            <span>{monitor.status === 'PAUSED' ? 'Resume' : 'Pause'}</span>
          </button>
          <button
            type="button"
            className={`${styles.btnAction} ${styles.btnDangerAction}`}
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={14} />
            <span>Delete</span>
          </button>
        </div>
      </div>

      {/* Deploy Maintenance Controls */}
      <div className={styles.maintenanceBar}>
        <div className={styles.maintenanceLabel}>
          <Wrench size={15} />
          <span>
            {inMaintenance
              ? `Maintenance active until ${new Date(monitor.maintenanceUntil).toLocaleTimeString()} (outage alerts suppressed)`
              : 'Deploy Maintenance Window (suppresses outage emails & webhooks during restarts)'}
          </span>
        </div>
        <div className={styles.maintenanceActions}>
          {inMaintenance ? (
            <button
              type="button"
              className={styles.maintBtnActive}
              disabled={maintSaving}
              onClick={() => handleMaintenance(0)}
            >
              End Maintenance
            </button>
          ) : (
            <>
              <button
                type="button"
                className={styles.maintBtn}
                disabled={maintSaving}
                onClick={() => handleMaintenance(15)}
              >
                15 min
              </button>
              <button
                type="button"
                className={styles.maintBtn}
                disabled={maintSaving}
                onClick={() => handleMaintenance(60)}
              >
                1 hour
              </button>
              <button
                type="button"
                className={styles.maintBtn}
                disabled={maintSaving}
                onClick={() => handleMaintenance(240)}
              >
                4 hours
              </button>
            </>
          )}
        </div>
      </div>

      {/* Key Metrics */}
      <div className={styles.metricsGrid}>
        <div className={styles.metricCard}>
          <div className={styles.metricLabel}>Uptime (24h / 7d / 30d)</div>
          <div className={styles.metricValue} style={{ color: 'var(--color-status-up)' }}>
            {monitor.uptime24h ?? uptimePct}%
          </div>
          <div className={styles.metricSub}>
            7d: {monitor.uptime7d ?? uptimePct}% · 30d: {monitor.uptime30d ?? uptimePct}%
          </div>
        </div>
        <div className={styles.metricCard}>
          <div className={styles.metricLabel}>Average Latency</div>
          <div className={styles.metricValue}>{avgLatency > 0 ? `${avgLatency} ms` : '-'}</div>
        </div>
        <div className={styles.metricCard}>
          <div className={styles.metricLabel}>Min / Max Latency</div>
          <div className={styles.metricValue} style={{ fontSize: '1.125rem' }}>
            {minLatency} / {maxLatency} ms
          </div>
        </div>
        <div className={styles.metricCard}>
          <div className={styles.metricLabel}>Check Frequency</div>
          <div className={styles.metricValue}>
            {Math.round(monitor.interval / 60)}m (
            {monitor.type === 'tcp'
              ? `TCP:${monitor.port}`
              : monitor.type === 'dns'
              ? `DNS:${monitor.dnsRecordType || 'A'}`
              : monitor.method}
            )
          </div>
        </div>
        <div className={styles.metricCard}>
          <div className={styles.metricLabel}>
            {isNonHttp ? 'Probe Protocol' : 'SSL Certificate'}
          </div>
          <div
            className={styles.metricValue}
            style={{
              fontSize: '1rem',
              color: monitor.sslInfo?.valid ? 'var(--color-status-up)' : 'var(--color-text-secondary)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <ShieldCheck size={16} />
            <span>
              {isNonHttp
                ? `${monitor.type.toUpperCase()} Probe`
                : monitor.sslInfo?.daysRemaining != null
                ? `${monitor.sslInfo.daysRemaining}d remaining`
                : 'HTTP / N/A'}
            </span>
          </div>
        </div>
      </div>

      {/* 90-Day Daily Uptime Bar */}
      <div className={styles.stripPanel}>
        <div className={styles.panelHeader}>
          <div className={styles.panelTitle}>
            <Calendar size={16} />
            <span>90-Day Daily Uptime Rollup</span>
          </div>
          <span className={styles.panelSub}>Hover any day for UTC uptime & average latency</span>
        </div>
        <UptimeStrip dailyRollups={dailyUptime} slots={90} size="lg" />
      </div>

      {/* 50-Check Heartbeat Strip */}
      <div className={styles.stripPanel}>
        <div className={styles.panelHeader}>
          <div className={styles.panelTitle}>
            <Activity size={16} />
            <span>Heartbeat History Strip (Last 50 Checks)</span>
          </div>
          <span className={styles.panelSub}>Hover any bar to inspect probe telemetry</span>
        </div>
        <UptimeStrip heartbeats={heartbeats} slots={50} size="lg" />
      </div>

      {/* Latency Curve Chart */}
      <div className={styles.chartCard}>
        <div className={styles.panelHeader}>
          <div>
            <div className={styles.panelTitle}>Response Time Telemetry</div>
            <div className={styles.panelSub}>
              Last 50 probes (Cold-boot detection threshold: 18,000 ms)
            </div>
          </div>
        </div>

        <div className={styles.chartWrapper}>
          {chartData.length === 0 ? (
            <div style={{ textAlign: 'center', paddingTop: '110px', color: 'var(--color-text-muted)' }}>
              No heartbeats logged yet. Run a manual ping or wait for the next interval.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="latencyGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1c2436" vertical={false} />
                <XAxis dataKey="time" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} unit="ms" />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const p = payload[0].payload;
                      return (
                        <div className={styles.customTooltip}>
                          <div>
                            <strong>Time:</strong> {p.time}
                          </div>
                          <div>
                            <strong>Latency:</strong> {p.latency} ms
                          </div>
                          <div>
                            <strong>Status:</strong> {p.status} ({p.code || 'N/A'})
                          </div>
                          {p.isColdBoot && (
                            <div style={{ color: 'var(--color-status-coldboot)', fontWeight: 600 }}>
                              Cold Boot Wakeup Detected
                            </div>
                          )}
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="latency"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#latencyGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Incidents & Heartbeats Side by Side */}
      <div className={styles.tablesGrid}>
        <div className={styles.tableCard}>
          <div className={styles.panelTitle} style={{ marginBottom: 'var(--space-4)' }}>
            <AlertTriangle size={16} style={{ color: 'var(--color-status-down)' }} />
            <span>Incident Log</span>
          </div>

          {incidents.length === 0 ? (
            <div className={styles.emptyTableNote}>
              Zero incidents recorded. Endpoint has remained operational.
            </div>
          ) : (
            <table className={styles.logTable}>
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Started</th>
                  <th>Duration</th>
                  <th>Cause</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((inc) => (
                  <tr key={inc._id}>
                    <td>
                      <span
                        className={
                          inc.status === 'OPEN' ? styles.statusOpen : styles.statusResolved
                        }
                      >
                        {inc.status}
                      </span>
                    </td>
                    <td className={styles.monoCol}>
                      {new Date(inc.startedAt).toLocaleString()}
                    </td>
                    <td>
                      {inc.durationSeconds
                        ? `${Math.max(1, Math.round(inc.durationSeconds / 60))}m`
                        : 'Ongoing'}
                    </td>
                    <td style={{ color: 'var(--color-status-down)' }}>{inc.errorCause}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className={styles.tableCard}>
          <div className={styles.panelTitle} style={{ marginBottom: 'var(--space-4)' }}>
            <HeartPulse size={16} style={{ color: 'var(--color-status-up)' }} />
            <span>Recent Heartbeat Probes</span>
          </div>

          {heartbeats.length === 0 ? (
            <div className={styles.emptyTableNote}>No heartbeats logged yet.</div>
          ) : (
            <table className={styles.logTable}>
              <thead>
                <tr>
                  <th>Status</th>
                  <th>HTTP</th>
                  <th>Latency</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {heartbeats
                  .slice(-10)
                  .reverse()
                  .map((hb) => (
                    <tr key={hb._id}>
                      <td>
                        <StatusBadge status={hb.status} isColdBoot={hb.isColdBoot} />
                      </td>
                      <td className={styles.monoCol}>{hb.statusCode || 'ERR'}</td>
                      <td className={styles.monoCol}>{hb.latencyMs} ms</td>
                      <td className={styles.monoCol}>
                        {new Date(hb.createdAt).toLocaleTimeString()}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {showEditModal && (
        <MonitorModal
          monitor={monitor}
          onClose={() => setShowEditModal(false)}
          onSaved={() => {
            setShowEditModal(false);
            fetchDetail();
          }}
        />
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Delete Monitor"
        message={`Delete "${monitor.name}" permanently? All heartbeats and incident records will be erased.`}
        confirmLabel="Delete Monitor"
        variant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
