import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  X,
  Zap,
  Activity,
  Clock,
  AlertCircle,
  Check,
  Globe,
  Server,
  Network,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
} from 'lucide-react';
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

const PROTOCOL_OPTIONS = [
  { value: 'keepalive', label: 'HTTP / Keep-Alive', icon: Globe },
  { value: 'tcp', label: 'TCP Port', icon: Server },
  { value: 'dns', label: 'DNS Lookup', icon: Network },
];

const TCP_PORT_PRESETS = [
  { label: 'Postgres 5432', port: 5432 },
  { label: 'Redis 6379', port: 6379 },
  { label: 'MySQL 3306', port: 3306 },
  { label: 'SSH 22', port: 22 },
  { label: 'HTTPS 443', port: 443 },
];

function toHeaderRows(rawHeaders) {
  if (!rawHeaders || typeof rawHeaders !== 'object') return [];
  return Object.entries(rawHeaders).map(([key, value]) => ({ key, value: String(value) }));
}

export default function MonitorModal({ monitor = null, onClose, onSaved }) {
  const toast = useToast();
  const isEditing = Boolean(monitor);

  const initialProtocol =
    monitor?.type === 'tcp' ? 'tcp' : monitor?.type === 'dns' ? 'dns' : 'keepalive';

  const [protocol, setProtocol] = useState(initialProtocol);
  const [name, setName] = useState(monitor?.name || '');
  const [url, setUrl] = useState(monitor?.url || '');
  const [port, setPort] = useState(monitor?.port || 5432);
  const [dnsRecordType, setDnsRecordType] = useState(monitor?.dnsRecordType || 'A');
  const [dnsExpectedValue, setDnsExpectedValue] = useState(monitor?.dnsExpectedValue || '');
  const [interval, setIntervalVal] = useState(monitor?.interval || 840);
  const [method, setMethod] = useState(monitor?.method || 'HEAD');
  const [timeout, setTimeoutVal] = useState(monitor?.timeout || 45000);
  const [isKeepAlive, setIsKeepAlive] = useState(monitor?.isKeepAlive ?? true);
  const [keyword, setKeyword] = useState(monitor?.keyword || '');
  const [expectedCodesText, setExpectedCodesText] = useState(
    Array.isArray(monitor?.expectedStatusCodes) && monitor.expectedStatusCodes.length > 0
      ? monitor.expectedStatusCodes.join(', ')
      : '200, 201, 204, 301, 302'
  );
  const [headerRows, setHeaderRows] = useState(() => toHeaderRows(monitor?.headers));
  const [body, setBody] = useState(monitor?.body || '');
  const [showAdvancedHttp, setShowAdvancedHttp] = useState(
    Boolean(monitor?.body || (monitor?.headers && Object.keys(monitor.headers).length > 0))
  );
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
    setProtocol('keepalive');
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

  const addHeaderRow = () => {
    setHeaderRows((prev) => [...prev, { key: '', value: '' }]);
  };

  const updateHeaderRow = (idx, field, val) => {
    setHeaderRows((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row)));
  };

  const removeHeaderRow = (idx) => {
    setHeaderRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const token = localStorage.getItem('authToken');
      const headersObj = {};
      for (const row of headerRows) {
        const k = row.key.trim();
        if (k) headersObj[k] = row.value;
      }

      const parsedStatusCodes = expectedCodesText
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n >= 100 && n < 600);

      const payload = {
        name,
        url,
        type: protocol,
        port: protocol === 'tcp' ? Number(port) : null,
        dnsRecordType: protocol === 'dns' ? dnsRecordType : 'A',
        dnsExpectedValue: protocol === 'dns' && dnsExpectedValue ? dnsExpectedValue.trim() : null,
        interval: Number(interval),
        method,
        timeout: Number(timeout),
        isKeepAlive: protocol === 'keepalive' ? isKeepAlive : false,
        keyword: protocol === 'keepalive' ? keyword || null : null,
        headers: protocol === 'keepalive' ? headersObj : {},
        body: protocol === 'keepalive' && ['POST', 'PUT'].includes(method) ? body || null : null,
        expectedStatusCodes:
          protocol === 'keepalive' && parsedStatusCodes.length > 0 ? parsedStatusCodes : undefined,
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
                Configure HTTP keep-alive, TCP port, or DNS probes and schedules.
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

        <div className={styles.formGroup}>
          <label className={styles.label}>Probe Protocol</label>
          <div className={styles.protocolGrid}>
            {PROTOCOL_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  type="button"
                  key={opt.value}
                  className={`${styles.protocolBtn} ${
                    protocol === opt.value ? styles.protocolBtnActive : ''
                  }`}
                  onClick={() => setProtocol(opt.value)}
                >
                  <Icon size={15} />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {protocol === 'keepalive' && (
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
        )}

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
                placeholder={
                  protocol === 'tcp'
                    ? 'e.g. Primary PostgreSQL'
                    : protocol === 'dns'
                    ? 'e.g. Apex Domain A Record'
                    : 'e.g. Render API Backend'
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="mon-url" className={styles.label}>
                {protocol === 'keepalive' ? 'Target URL' : 'Target Hostname / Domain'}
              </label>
              <input
                id="mon-url"
                type="text"
                className={styles.input}
                placeholder={
                  protocol === 'tcp'
                    ? 'db.example.com'
                    : protocol === 'dns'
                    ? 'api.example.com'
                    : 'https://my-app.onrender.com/health'
                }
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                required
              />
            </div>
          </div>

          {protocol === 'tcp' && (
            <div className={styles.formGroup}>
              <div className={styles.grid2}>
                <div>
                  <label htmlFor="mon-port" className={styles.label}>
                    TCP Port (1 - 65535)
                  </label>
                  <input
                    id="mon-port"
                    type="number"
                    min={1}
                    max={65535}
                    className={styles.input}
                    value={port}
                    onChange={(e) => setPort(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="mon-timeout" className={styles.label}>
                    Connect Timeout (ms)
                  </label>
                  <input
                    id="mon-timeout"
                    type="number"
                    min={2000}
                    max={60000}
                    step={1000}
                    className={styles.input}
                    value={timeout}
                    onChange={(e) => setTimeoutVal(e.target.value)}
                  />
                </div>
              </div>
              <div className={styles.quickPortRow}>
                {TCP_PORT_PRESETS.map((p) => (
                  <button
                    key={p.port}
                    type="button"
                    className={`${styles.portChip} ${
                      Number(port) === p.port ? styles.portChipActive : ''
                    }`}
                    onClick={() => setPort(p.port)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {protocol === 'dns' && (
            <div className={styles.grid2}>
              <div className={styles.formGroup}>
                <label htmlFor="mon-dns-type" className={styles.label}>
                  DNS Record Type
                </label>
                <select
                  id="mon-dns-type"
                  className={styles.select}
                  value={dnsRecordType}
                  onChange={(e) => setDnsRecordType(e.target.value)}
                >
                  <option value="A">A (IPv4 Address)</option>
                  <option value="AAAA">AAAA (IPv6 Address)</option>
                  <option value="CNAME">CNAME (Canonical Alias)</option>
                  <option value="MX">MX (Mail Exchange)</option>
                  <option value="TXT">TXT (Verification Record)</option>
                </select>
              </div>
              <div className={styles.formGroup}>
                <label htmlFor="mon-dns-expected" className={styles.label}>
                  Expected Value (Optional)
                </label>
                <input
                  id="mon-dns-expected"
                  type="text"
                  className={styles.input}
                  placeholder="e.g. cname.vercel-dns.com"
                  value={dnsExpectedValue}
                  onChange={(e) => setDnsExpectedValue(e.target.value)}
                />
              </div>
            </div>
          )}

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

          {protocol === 'keepalive' && (
            <>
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
                    <option value="PUT">PUT (Payload Probe)</option>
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
                <button
                  type="button"
                  className={styles.advancedToggle}
                  onClick={() => setShowAdvancedHttp((prev) => !prev)}
                >
                  <span>Advanced HTTP Headers & Body</span>
                  {showAdvancedHttp ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </button>

                {showAdvancedHttp && (
                  <div className={styles.advancedBody}>
                    <div className={styles.formGroup}>
                      <label htmlFor="mon-codes" className={styles.label}>
                        Accepted HTTP Status Codes
                      </label>
                      <input
                        id="mon-codes"
                        type="text"
                        className={styles.input}
                        placeholder="200, 201, 204, 301, 302"
                        value={expectedCodesText}
                        onChange={(e) => setExpectedCodesText(e.target.value)}
                      />
                    </div>

                    <div className={styles.formGroup}>
                      <div className={styles.headersTop}>
                        <label className={styles.label}>Custom Request Headers</label>
                        <button type="button" className={styles.addHeaderBtn} onClick={addHeaderRow}>
                          <Plus size={13} />
                          <span>Add Header</span>
                        </button>
                      </div>
                      {headerRows.length === 0 ? (
                        <div className={styles.emptyHeadersHint}>
                          No custom headers configured (e.g. Authorization, x-api-key).
                        </div>
                      ) : (
                        <div className={styles.headerRows}>
                          {headerRows.map((row, idx) => (
                            <div key={idx} className={styles.headerRow}>
                              <input
                                type="text"
                                className={styles.input}
                                placeholder="Header name"
                                value={row.key}
                                onChange={(e) => updateHeaderRow(idx, 'key', e.target.value)}
                              />
                              <input
                                type="text"
                                className={styles.input}
                                placeholder="Value"
                                value={row.value}
                                onChange={(e) => updateHeaderRow(idx, 'value', e.target.value)}
                              />
                              <button
                                type="button"
                                className={styles.removeHeaderBtn}
                                onClick={() => removeHeaderRow(idx)}
                                aria-label="Remove header"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {['POST', 'PUT'].includes(method) && (
                      <div className={styles.formGroup}>
                        <label htmlFor="mon-body" className={styles.label}>
                          Request Body (JSON / Raw)
                        </label>
                        <textarea
                          id="mon-body"
                          rows={3}
                          className={styles.textarea}
                          placeholder='{"ping": true}'
                          value={body}
                          onChange={(e) => setBody(e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                )}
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
            </>
          )}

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
