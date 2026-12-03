import React, { useState } from 'react';
import styles from './UptimeStrip.module.css';

function buildDailyTicks(dailyRollups, slots) {
  const byDate = new Map(dailyRollups.map((d) => [d.date, d]));
  const result = [];
  const today = new Date();

  for (let i = slots - 1; i >= 0; i -= 1) {
    const dt = new Date(today.getTime() - i * 86400000);
    const dateKey = dt.toISOString().slice(0, 10);
    const row = byDate.get(dateKey);

    if (!row || !row.totalChecks) {
      result.push({ empty: true, key: dateKey, date: dateKey, isDaily: true });
    } else {
      const uptimePct = Math.round((row.upChecks / row.totalChecks) * 1000) / 10;
      const avgLatency = Math.round(row.totalLatencyMs / row.totalChecks);
      result.push({
        empty: false,
        isDaily: true,
        key: dateKey,
        date: dateKey,
        uptimePct,
        avgLatency,
        totalChecks: row.totalChecks,
        upChecks: row.upChecks,
        downChecks: row.downChecks,
        coldBootChecks: row.coldBootChecks,
      });
    }
  }

  return result;
}

export default function UptimeStrip({ heartbeats = [], dailyRollups = null, slots = 24, size = 'sm' }) {
  const [hovered, setHovered] = useState(null);

  const isDailyMode = Array.isArray(dailyRollups);
  let ticks;

  if (isDailyMode) {
    ticks = buildDailyTicks(dailyRollups, slots);
  } else {
    const visible = heartbeats.slice(-slots);
    const emptyCount = Math.max(0, slots - visible.length);
    ticks = [
      ...Array.from({ length: emptyCount }, (_, i) => ({ empty: true, key: `empty-${i}` })),
      ...visible.map((hb, i) => ({ ...hb, empty: false, key: hb._id || `hb-${i}` })),
    ];
  }

  return (
    <div
      className={`${styles.stripContainer} ${isDailyMode ? styles.stripDense : ''}`}
      onMouseLeave={() => setHovered(null)}
      aria-label={isDailyMode ? `Last ${slots} days uptime` : `Recent ${slots} heartbeat checks`}
    >
      {ticks.map((tick) => {
        let stateClass = styles.tickEmpty;
        if (!tick.empty) {
          if (tick.isDaily) {
            if (tick.uptimePct < 95) stateClass = styles.tickDown;
            else if (tick.downChecks > 0 || tick.coldBootChecks > 0) stateClass = styles.tickColdBoot;
            else stateClass = styles.tickUp;
          } else {
            stateClass =
              tick.status === 'DOWN'
                ? styles.tickDown
                : tick.isColdBoot
                ? styles.tickColdBoot
                : styles.tickUp;
          }
        }

        return (
          <div
            key={tick.key}
            className={`${styles.tick} ${size === 'lg' ? styles.tickLarge : ''} ${
              isDailyMode ? styles.tickDaily : ''
            } ${stateClass}`}
            onMouseEnter={(e) => {
              if (tick.empty && !tick.isDaily) {
                setHovered(null);
                return;
              }
              const rect = e.currentTarget.getBoundingClientRect();
              setHovered({
                tick,
                x: Math.min(rect.left, window.innerWidth - 210),
                y: rect.top - (tick.isDaily ? 92 : 78),
              });
            }}
          />
        );
      })}

      {hovered && (
        <div
          className={styles.tooltip}
          style={{ left: `${hovered.x}px`, top: `${Math.max(12, hovered.y)}px` }}
        >
          {hovered.tick.isDaily ? (
            hovered.tick.empty ? (
              <>
                <div className={styles.tooltipRow}>
                  <span className={styles.tooltipLabel}>Date</span>
                  <strong>{hovered.tick.date}</strong>
                </div>
                <div className={styles.tooltipTime}>No telemetry recorded</div>
              </>
            ) : (
              <>
                <div className={styles.tooltipRow}>
                  <span className={styles.tooltipLabel}>Uptime</span>
                  <strong>{hovered.tick.uptimePct}%</strong>
                </div>
                <div className={styles.tooltipRow}>
                  <span className={styles.tooltipLabel}>Checks</span>
                  <span>
                    {hovered.tick.upChecks}/{hovered.tick.totalChecks}
                  </span>
                </div>
                <div className={styles.tooltipRow}>
                  <span className={styles.tooltipLabel}>Avg Latency</span>
                  <span>{hovered.tick.avgLatency} ms</span>
                </div>
                <div className={styles.tooltipTime}>{hovered.tick.date} (UTC)</div>
              </>
            )
          ) : (
            <>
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
            </>
          )}
        </div>
      )}
    </div>
  );
}

