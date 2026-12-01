import React, { useState } from 'react';
import styles from './UptimeStrip.module.css';

export default function UptimeStrip({ heartbeats = [], slots = 24, size = 'sm' }) {
  const [hovered, setHovered] = useState(null);

  const visible = heartbeats.slice(-slots);
  const emptyCount = Math.max(0, slots - visible.length);
  const ticks = [
    ...Array.from({ length: emptyCount }, (_, i) => ({ empty: true, key: `empty-${i}` })),
    ...visible.map((hb, i) => ({ ...hb, empty: false, key: hb._id || `hb-${i}` })),
  ];

  return (
    <div
      className={styles.stripContainer}
      onMouseLeave={() => setHovered(null)}
      aria-label={`Recent ${slots} heartbeat checks`}
    >
      {ticks.map((tick) => {
        const stateClass = tick.empty
          ? styles.tickEmpty
          : tick.status === 'DOWN'
          ? styles.tickDown
          : tick.isColdBoot
          ? styles.tickColdBoot
          : styles.tickUp;

        return (
          <div
            key={tick.key}
            className={`${styles.tick} ${size === 'lg' ? styles.tickLarge : ''} ${stateClass}`}
            onMouseEnter={(e) => {
              if (tick.empty) {
                setHovered(null);
                return;
              }
              const rect = e.currentTarget.getBoundingClientRect();
              setHovered({
                tick,
                x: Math.min(rect.left, window.innerWidth - 200),
                y: rect.top - 78,
              });
            }}
          />
        );
      })}

      {hovered && (
        <div className={styles.tooltip} style={{ left: `${hovered.x}px`, top: `${Math.max(12, hovered.y)}px` }}>
          <div className={styles.tooltipRow}>
            <span className={styles.tooltipLabel}>Status</span>
            <strong>
              {hovered.tick.isColdBoot ? 'Cold Boot' : hovered.tick.status}
              {hovered.tick.statusCode ? ` (${hovered.tick.statusCode})` : ''}
            </strong>
          </div>
          <div className={styles.tooltipRow}>
            <span className={styles.tooltipLabel}>Latency</span>
            <span>{hovered.tick.latencyMs} ms</span>
          </div>
          <div className={styles.tooltipTime}>
            {new Date(hovered.tick.createdAt).toLocaleString()}
          </div>
        </div>
      )}
    </div>
  );
}

