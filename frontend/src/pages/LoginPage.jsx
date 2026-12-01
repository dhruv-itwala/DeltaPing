import React from 'react';
import { GoogleLoginButton } from 'delta-react-google-authentication';
import { Zap, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import styles from './LoginPage.module.css';

export default function LoginPage({ onClose }) {
  const { backendUrl } = useAuth();

  return (
    <div className={styles.loginWrapper}>
      <div className={styles.loginCard}>
        {onClose && (
          <button
            type="button"
            className={styles.closeModalBtn}
            onClick={onClose}
            aria-label="Close sign in dialog"
          >
            <X size={18} />
          </button>
        )}

        <div className={styles.brandHeader}>
          <div className={styles.brandBadge}>
            <div className={styles.brandIcon}>
              <Zap size={18} strokeWidth={2.2} />
            </div>
            <span className={styles.brandName}>DeltaPing</span>
          </div>
          <h2 className={styles.cardTitle}>Sign in to DeltaPing</h2>
          <p className={styles.cardSubtitle}>
            Access your monitor fleet, keep-alive schedules, and outage alerts.
          </p>
        </div>

        <div className={styles.googleBtnWrapper}>
          <GoogleLoginButton
            backendUrl={backendUrl}
            buttonText="Continue with Google"
            className={styles.googleBtn}
          />
        </div>

        <div className={styles.securityNote}>
          <ShieldCheck size={14} style={{ color: 'var(--color-status-up)', flexShrink: 0 }} />
          <span>Authenticated securely via Google OAuth 2.0</span>
        </div>
      </div>
    </div>
  );
}
