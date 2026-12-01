import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Globe, Plus, ExternalLink, Copy, Trash2, Code2 } from 'lucide-react';
import { useToast } from '../context/ToastContext.jsx';
import styles from './StatusPagesPage.module.css';

export default function StatusPagesPage({ onPreviewSlug }) {
  const toast = useToast();
  const [pages, setPages] = useState([]);
  const [monitors, setMonitors] = useState([]);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [creating, setCreating] = useState(false);

  const loadData = async () => {
    try {
      const token = localStorage.getItem('authToken');
      const [pagesRes, monRes] = await Promise.all([
        axios.get('/api/status-pages', { headers: { Authorization: `Bearer ${token}` } }),
        axios.get('/api/monitors', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      setPages(pagesRes.data.pages || []);
      setMonitors(monRes.data.monitors || []);
    } catch (err) {
      console.error('Error loading status pages:', err.message);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const toggleMonitorSelection = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const token = localStorage.getItem('authToken');
      await axios.post(
        '/api/status-pages',
        { title, slug, description, monitors: selectedIds },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success('Status page published', `Live at /status/${slug.toLowerCase()}`);
      setTitle('');
      setSlug('');
      setDescription('');
      setSelectedIds([]);
      loadData();
    } catch (err) {
      toast.error('Failed to publish', err.response?.data?.message || err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (page) => {
    try {
      const token = localStorage.getItem('authToken');
      await axios.delete(`/api/status-pages/${page._id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success('Status page deleted', `"${page.title}" was removed.`);
      loadData();
    } catch (err) {
      toast.error('Delete failed', err.response?.data?.message || err.message);
    }
  };

  const copyText = (text, label) => {
    navigator.clipboard.writeText(text);
    toast.info('Copied to clipboard', label);
  };

  const firstMonitor = monitors[0];
  const backendOrigin = import.meta.env.VITE_BACKEND_URL || window.location.origin;

  return (
    <div className={styles.pageWrap}>
      <div className={styles.layoutGrid}>
        <div className={styles.card}>
          <div className={styles.cardTitle}>
            <Globe size={18} style={{ color: 'var(--color-primary)' }} />
            <span>Create Public Status Page</span>
          </div>

          <form onSubmit={handleCreate}>
            <div className={styles.formGroup}>
              <label htmlFor="sp-title" className={styles.label}>
                Page Title
              </label>
              <input
                id="sp-title"
                type="text"
                className={styles.input}
                placeholder="e.g. Acme Cloud Services"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (!slug) {
                    setSlug(
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '-')
                        .replace(/^-|-$/g, '')
                    );
                  }
                }}
                required
              />
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="sp-slug" className={styles.label}>
                URL Slug (/status/slug)
              </label>
              <input
                id="sp-slug"
                type="text"
                className={styles.input}
                placeholder="acme-cloud"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                required
              />
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="sp-desc" className={styles.label}>
                Header Subtitle
              </label>
              <input
                id="sp-desc"
                type="text"
                className={styles.input}
                placeholder="Live operational metrics for our APIs"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className={styles.formGroup}>
              <label className={styles.label}>Include Monitors</label>
              <div className={styles.monitorCheckList}>
                {monitors.length === 0 ? (
                  <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                    Create at least one monitor first.
                  </span>
                ) : (
                  monitors.map((m) => (
                    <label key={m._id} className={styles.checkRow}>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(m._id)}
                        onChange={() => toggleMonitorSelection(m._id)}
                      />
                      <span>{m.name}</span>
                    </label>
                  ))
                )}
              </div>
            </div>

            <button type="submit" className={styles.btnPrimary} disabled={creating}>
              <Plus size={15} />
              <span>{creating ? 'Publishing...' : 'Publish Status Page'}</span>
            </button>
          </form>
        </div>

        <div className={styles.pagesList}>
          {pages.length === 0 ? (
            <div className={styles.card} style={{ textAlign: 'center', padding: '56px 24px' }}>
              <Globe size={28} style={{ color: 'var(--color-text-muted)', marginBottom: '10px' }} />
              <div style={{ fontWeight: 600, marginBottom: '4px' }}>No status pages yet</div>
              <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                Publish a live uptime page to share real-time service health with your users.
              </div>
            </div>
          ) : (
            pages.map((p) => {
              const publicUrl = `${window.location.origin}/status/${p.slug}`;
              return (
                <div key={p._id} className={styles.pageCard}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '1rem' }}>{p.title}</div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
                      {p.monitors?.length || 0} monitors linked
                    </div>
                    <div className={styles.slugText}>/status/{p.slug}</div>
                  </div>

                  <div className={styles.actionRow}>
                    <button
                      type="button"
                      className={styles.btnSmall}
                      onClick={() => onPreviewSlug(p.slug)}
                    >
                      <ExternalLink size={13} />
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      className={styles.btnSmall}
                      onClick={() => copyText(publicUrl, 'Public status link copied')}
                    >
                      <Copy size={13} />
                      <span>Copy Link</span>
                    </button>
                    <button
                      type="button"
                      className={`${styles.btnSmall} ${styles.btnDanger}`}
                      onClick={() => handleDelete(p)}
                      aria-label={`Delete ${p.title}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {firstMonitor && (
        <div className={styles.badgeSnippetCard}>
          <div className={styles.cardTitle} style={{ marginBottom: '8px' }}>
            <Code2 size={17} style={{ color: 'var(--color-status-up)' }} />
            <span>GitHub README Live Status Badge</span>
          </div>
          <p style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)', marginBottom: '12px' }}>
            Embed live SVG uptime badges for <strong>{firstMonitor.name}</strong> in any Markdown file:
          </p>
          <div className={styles.codeBox}>
            <span>
              {`![${firstMonitor.name}](${backendOrigin}/api/status-pages/badge/${firstMonitor._id})`}
            </span>
            <button
              type="button"
              className={styles.btnSmall}
              onClick={() =>
                copyText(
                  `![${firstMonitor.name}](${backendOrigin}/api/status-pages/badge/${firstMonitor._id})`,
                  'Markdown badge copied'
                )
              }
            >
              <Copy size={13} />
              <span>Copy</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

