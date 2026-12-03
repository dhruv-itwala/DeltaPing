import React from 'react';
import { CheckCircle2, XCircle, PauseCircle, Clock, Zap, Wrench } from 'lucide-react';
import styles from './StatusBadge.module.css';

export default function StatusBadge({ status, isColdBoot, maintenanceUntil }) {
  const inMaintenance = maintenanceUntil && new Date(maintenanceUntil) > new Date();

  if (inMaintenance) {
    return (
      <span
        className={`${styles.badge} ${styles.maintenance}`}
        title={`Maintenance window active until ${new Date(maintenanceUntil).toLocaleTimeString()}`}
      >
        <Wrench size={13} strokeWidth={2.2} />
        <span>Maintenance</span>
      </span>
    );
  }

  if (isColdBoot) {
    return (
      <span className={`${styles.badge} ${styles.coldboot}`} title="Woke up from cold sleep (>18s)">
        <Zap size={13} strokeWidth={2.2} />
        <span>Cold Boot</span>
      </span>
    );
  }

  switch (status?.toUpperCase()) {
    case 'UP':
      return (
        <span className={`${styles.badge} ${styles.up}`}>
          <CheckCircle2 size={13} strokeWidth={2.2} />
          <span>Operational</span>
        </span>
      );
    case 'DOWN':
      return (
        <span className={`${styles.badge} ${styles.down}`}>
          <XCircle size={13} strokeWidth={2.2} />
          <span>Down</span>
        </span>
      );
    case 'PAUSED':
      return (
        <span className={`${styles.badge} ${styles.paused}`}>
          <PauseCircle size={13} strokeWidth={2.2} />
          <span>Paused</span>
        </span>
      );
    case 'PENDING':
    default:
      return (
        <span className={`${styles.badge} ${styles.pending}`}>
          <Clock size={13} strokeWidth={2.2} />
          <span>Pending</span>
        </span>
      );
  }
}
