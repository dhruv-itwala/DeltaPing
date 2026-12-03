import React from 'react';
import {
  Zap,
  Activity,
  ShieldCheck,
  Bell,
  Clock,
  ArrowRight,
  CheckCircle2,
  Radio,
  Server,
} from 'lucide-react';
import styles from './LandingPage.module.css';

const SAMPLE_PROBES = [
  {
    name: 'Render Production API',
    url: 'https://api-service.onrender.com/health',
    interval: '14m HEAD',
    latency: '118 ms',
    ticks: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  },
  {
    name: 'DeltaPing Self-Keep-Alive',
    url: 'https://deltaping-backend.onrender.com/api/health',
    interval: '12m HEAD',
    latency: '42 ms',
    ticks: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  },
  {
    name: 'Cold-Boot Recovery Tracker',
    url: 'https://worker-node.onrender.com',
    interval: '14m GET',
    latency: '24,180 ms (Cold Boot)',
    hasColdBoot: true,
    ticks: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1],
  },
];

export default function LandingPage({ onOpenLogin, backendHealth }) {
  return (
    <div className={styles.landingWrap}>
      <header className={styles.header}>
        <div className={styles.brandGroup}>
          <div className={styles.brandIcon}>
            <Zap size={18} strokeWidth={2.2} />
          </div>
          <span className={styles.brandName}>DeltaPing</span>
        </div>

        <div className={styles.headerActions}>
          <button type="button" className={styles.btnGhost} onClick={onOpenLogin}>
            Sign In
          </button>
          <button type="button" className={styles.btnPrimary} onClick={onOpenLogin}>
            <span>Launch Dashboard</span>
            <ArrowRight size={15} />
          </button>
        </div>
      </header>

      <section className={styles.heroSection}>
        <div className={styles.heroContent}>
          <h1 className={styles.heroHeading}>
            Keep your Render and cloud services awake around the clock.
          </h1>

          <p className={styles.heroSubtext}>
            DeltaPing combines synthetic uptime monitoring with an anti-sleep keep-alive scheduler.
            Probe endpoints on custom intervals, distinguish 30-second cold boots from outages, and
            route instant alerts to email, Discord, or Telegram.
          </p>

          <div className={styles.ctaGroup}>
            <button type="button" className={styles.btnPrimaryLg} onClick={onOpenLogin}>
              <span>Continue with Google</span>
              <ArrowRight size={17} />
            </button>
            <a href="#capabilities" className={styles.btnSecondaryLg}>
              <span>Explore Capabilities</span>
            </a>
          </div>

          <div className={styles.heroSpecs}>
            <span className={styles.specItem}>
              <CheckCircle2 size={15} className={styles.specIcon} />
              <span>14-minute Render anti-sleep preset</span>
            </span>
            <span className={styles.specItem}>
              <CheckCircle2 size={15} className={styles.specIcon} />
              <span>12-minute backend self-pinger</span>
            </span>
            <span className={styles.specItem}>
              <CheckCircle2 size={15} className={styles.specIcon} />
              <span>Resend incident alerts</span>
            </span>
          </div>
        </div>

        <div className={styles.consolePanel} id="engine">
          <div className={styles.consoleHeader}>
            <div className={styles.consoleTitle}>
              <Activity size={15} style={{ color: 'var(--color-primary)' }} />
              <span>Synthetic Probe Telemetry</span>
            </div>
            <span className={styles.consoleStatusPill}>
              <Radio size={12} />
              <span>{backendHealth ? 'Backend Online' : 'Engine Ready'}</span>
            </span>
          </div>

          <div className={styles.consoleBody}>
            {SAMPLE_PROBES.map((probe) => (
              <div key={probe.name} className={styles.probeItem}>
                <div className={styles.probeRowTop}>
                  <div>
                    <div className={styles.probeName}>{probe.name}</div>
                    <div className={styles.probeUrl}>{probe.url}</div>
                  </div>
                  <div className={styles.probeMetrics}>
                    <span>{probe.interval}</span>
                    <span>{probe.latency}</span>
                  </div>
                </div>

                <div className={styles.probeBars} aria-hidden="true">
                  {probe.ticks.map((t, i) => (
                    <div
                      key={i}
                      className={`${styles.barTick} ${t === 2 ? styles.barTickWarm : ''}`}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.comparisonSection} id="capabilities">
        <div className={styles.sectionHeadingRow}>
          <div>
            <h2 className={styles.sectionHeading}>Built for modern sleep-prone cloud tiers</h2>
          </div>
          <p className={styles.sectionSub}>
            Generic monitors trigger false alerts when free-tier containers spin down. DeltaPing is
            engineered specifically to keep them warm and track real uptime.
          </p>
        </div>

        <div className={styles.compareGrid}>
          <div className={styles.featureBlock}>
            <div className={styles.featureIcon}>
              <Zap size={18} />
            </div>
            <h3 className={styles.featureTitle}>14-Minute Render Preset</h3>
            <p className={styles.featureDesc}>
              Auto-configures lightweight HEAD checks every 14 minutes with a 45-second timeout to
              defeat Render&apos;s 15-minute inactivity spin-down.
            </p>
          </div>

          <div className={styles.featureBlock}>
            <div className={styles.featureIcon}>
              <Server size={18} />
            </div>
            <h3 className={styles.featureTitle}>Self-Keep-Alive Runner</h3>
            <p className={styles.featureDesc}>
              DeltaPing&apos;s Express backend pings its own health endpoint every 12 minutes so your
              monitoring infrastructure stays warm 24/7.
            </p>
          </div>

          <div className={styles.featureBlock}>
            <div className={styles.featureIcon}>
              <Clock size={18} />
            </div>
            <h3 className={styles.featureTitle}>Daytime Quota Preserver</h3>
            <p className={styles.featureDesc}>
              Restrict active pinging to daytime hours in your local timezone to conserve Render&apos;s
              750 monthly free instance hours.
            </p>
          </div>

          <div className={styles.featureBlock}>
            <div className={styles.featureIcon}>
              <Bell size={18} />
            </div>
            <h3 className={styles.featureTitle}>Debounced Incident Alerts</h3>
            <p className={styles.featureDesc}>
              Retries failed pings twice with a 5-second backoff before opening an incident and
              dispatching Resend email, Discord, Slack, or Telegram alerts.
            </p>
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ShieldCheck size={15} style={{ color: 'var(--color-status-up)' }} />
          <span>DeltaPing - Open-Source MERN Uptime &amp; Keep-Alive Platform</span>
        </div>
        <span>Built by Dhruv Itwala ❤️</span>
      </footer>
    </div>
  );
}

