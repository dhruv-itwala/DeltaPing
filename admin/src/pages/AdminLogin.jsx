import React, { useState } from 'react';
import { ShieldCheck, AlertCircle, LogIn, Lock } from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext.jsx';
import styles from './AdminLogin.module.css';

export default function AdminLogin() {
  const { loginWithEmail, authError } = useAdminAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    setLoading(true);

    const res = await loginWithEmail(email, password);
    setLoading(false);
    if (!res.success) {
      setLocalError(res.error || 'Authentication failed');
    }
  };

  return (
    <div className={styles.loginWrapper}>
      <div className={styles.loginCard}>
        <div className={styles.brandHeader}>
          <div className={styles.shieldIcon}>
            <ShieldCheck size={24} />
          </div>
          <div className={styles.brandRow}>
            <span className={styles.brandName}>DeltaPing</span>
            <span className={styles.adminPill}>Admin</span>
          </div>
          <p className={styles.cardSubtitle}>
            Private command center. Sign in with your administrator email and password.
          </p>
        </div>

        {(localError || authError) && (
          <div className={styles.errorBanner} role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{localError || authError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className={styles.formGroup}>
            <label htmlFor="admin-email" className={styles.label}>
              Administrator Email
            </label>
            <input
              id="admin-email"
              type="email"
              className={styles.input}
              placeholder="admin@deltaping.app"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="admin-pass" className={styles.label}>
              Password
            </label>
            <input
              id="admin-pass"
              type="password"
              className={styles.input}
              placeholder="Enter administrator password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <button type="submit" className={styles.submitBtn} disabled={loading}>
            <LogIn size={16} />
            <span>{loading ? 'Authenticating...' : 'Sign In to Admin Panel'}</span>
          </button>
        </form>

        <div className={styles.securityNote}>
          <Lock size={13} style={{ color: 'var(--color-admin-accent)', flexShrink: 0 }} />
          <span>Protected owner-only access</span>
        </div>
      </div>
    </div>
  );
}
