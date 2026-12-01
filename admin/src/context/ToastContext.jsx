import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, XCircle, Info, X } from 'lucide-react';
import styles from './Toast.module.css';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ title, description = '', type = 'info', duration = 4200 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-4), { id, title, description, type }]);
      if (duration > 0) setTimeout(() => removeToast(id), duration);
    },
    [removeToast]
  );

  const toast = {
    success: (title, description) => addToast({ title, description, type: 'success' }),
    error: (title, description) => addToast({ title, description, type: 'error', duration: 5500 }),
    info: (title, description) => addToast({ title, description, type: 'info' }),
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className={styles.toastStack} aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`${styles.toast} ${
              t.type === 'success'
                ? styles.toastSuccess
                : t.type === 'error'
                ? styles.toastError
                : styles.toastInfo
            }`}
            role="status"
          >
            {t.type === 'success' ? (
              <CheckCircle2 size={18} style={{ color: 'var(--color-status-up)', flexShrink: 0, marginTop: '2px' }} />
            ) : t.type === 'error' ? (
              <XCircle size={18} style={{ color: 'var(--color-status-down)', flexShrink: 0, marginTop: '2px' }} />
            ) : (
              <Info size={18} style={{ color: 'var(--color-admin-accent)', flexShrink: 0, marginTop: '2px' }} />
            )}
            <div className={styles.toastBody}>
              <div className={styles.toastTitle}>{t.title}</div>
              {t.description && <div className={styles.toastDesc}>{t.description}</div>}
            </div>
            <button
              type="button"
              className={styles.closeBtn}
              onClick={() => removeToast(t.id)}
              aria-label="Dismiss"
            >
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

