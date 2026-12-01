import cron from 'node-cron';

/**
 * Self-Keep-Alive Service
 * Prevents Render's free tier from spinning down after 15 minutes of inactivity.
 * Pings own /api/health endpoint every 12 minutes.
 */
class SelfKeepAliveService {
  constructor() {
    this.task = null;
    this.pingIntervalMinutes = 12; // Render sleeps at 15 minutes
  }

  getSelfUrl() {
    // Render provides RENDER_EXTERNAL_URL automatically in production
    return (
      process.env.RENDER_EXTERNAL_URL ||
      process.env.SELF_URL ||
      `http://localhost:${process.env.PORT || 5000}`
    );
  }

  start() {
    const rawUrl = this.getSelfUrl();
    const cleanUrl = rawUrl.replace(/\/+$/, '');
    const healthEndpoint = `${cleanUrl}/api/health`;

    console.log(`🚀 [Self-Keep-Alive] Initialized for target: ${healthEndpoint}`);
    console.log(`⏱️  [Self-Keep-Alive] Running every ${this.pingIntervalMinutes} minutes`);

    // Cron expression: runs every 12 minutes
    this.task = cron.schedule(`*/${this.pingIntervalMinutes} * * * *`, async () => {
      try {
        const start = Date.now();
        const response = await fetch(healthEndpoint, {
          method: 'HEAD',
          headers: {
            'User-Agent': 'DeltaPing-SelfKeepAlive/1.0 (+https://github.com/Dhruv-Itwala/DeltaPing)',
            'Cache-Control': 'no-cache',
          },
          signal: AbortSignal.timeout(10000), // 10s timeout
        });
        const duration = Date.now() - start;

        if (response.ok) {
          console.log(`💚 [Self-Keep-Alive] Ping success (${response.status}) in ${duration}ms`);
        } else {
          console.warn(`⚠️ [Self-Keep-Alive] Ping returned status ${response.status} in ${duration}ms`);
        }
      } catch (error) {
        console.error(`❌ [Self-Keep-Alive] Ping failed: ${error.message}`);
      }
    });
  }

  stop() {
    if (this.task) {
      this.task.stop();
      console.log('🛑 [Self-Keep-Alive] Stopped.');
    }
  }
}

export const selfKeepAliveService = new SelfKeepAliveService();

