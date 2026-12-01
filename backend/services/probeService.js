import tls from 'tls';
import { URL } from 'url';

/**
 * Probe Service
 * High-performance HTTP/HEAD/GET probe runner with Render cold-boot detection.
 */
class ProbeService {
  /**
   * Execute an HTTP probe against a monitor target
   * @param {Object} monitor - Mongoose Monitor document
   * @returns {Promise<Object>} Probe result telemetry
   */
  async executeProbe(monitor) {
    const start = performance.now();
    let isColdBoot = false;

    try {
      const headers = {
        'User-Agent': 'DeltaPing-KeepAlive/1.0 (+https://github.com/Dhruv-Itwala/DeltaPing)',
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
        Accept: '*/*',
      };

      // Merge user-defined custom headers
      if (monitor.headers) {
        if (monitor.headers instanceof Map) {
          monitor.headers.forEach((val, key) => {
            headers[key] = val;
          });
        } else if (typeof monitor.headers === 'object') {
          Object.assign(headers, monitor.headers);
        }
      }

      const method = monitor.method || (monitor.isKeepAlive ? 'HEAD' : 'GET');
      const timeoutMs = monitor.timeout || (monitor.isKeepAlive ? 45000 : 15000);

      const requestOptions = {
        method,
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      };

      if (['POST', 'PUT'].includes(method) && monitor.body) {
        requestOptions.body = monitor.body;
        if (!headers['Content-Type']) {
          headers['Content-Type'] = 'application/json';
        }
      }

      const response = await fetch(monitor.url, requestOptions);
      const latencyMs = Math.round(performance.now() - start);

      // Cold Boot Detection: Render free tiers take 20-50s to boot from sleep
      if (latencyMs >= 18000 && response.ok) {
        isColdBoot = true;
      }

      // Validate HTTP Status Code
      const expectedCodes = monitor.expectedStatusCodes || [200, 201, 204, 301, 302];
      const isStatusExpected = expectedCodes.includes(response.status);

      // Validate Keyword matching if required
      let keywordMatched = true;
      if (monitor.keyword && method !== 'HEAD') {
        const text = await response.text();
        keywordMatched = text.includes(monitor.keyword);
      }

      const isUp = isStatusExpected && keywordMatched;

      return {
        status: isUp ? 'UP' : 'DOWN',
        statusCode: response.status,
        latencyMs,
        isColdBoot,
        errorMessage: !isStatusExpected
          ? `Unexpected status code: ${response.status}`
          : !keywordMatched
          ? `Expected keyword "${monitor.keyword}" not found in response`
          : null,
      };
    } catch (error) {
      const latencyMs = Math.round(performance.now() - start);
      let errorMsg = error.message;

      if (error.name === 'TimeoutError') {
        errorMsg = `Connection timed out after ${monitor.timeout || 15000}ms`;
      } else if (error.code === 'ECONNREFUSED') {
        errorMsg = 'Connection refused by remote host';
      } else if (error.code === 'ENOTFOUND') {
        errorMsg = 'DNS lookup failed: Hostname not found';
      }

      return {
        status: 'DOWN',
        statusCode: null,
        latencyMs,
        isColdBoot: false,
        errorMessage: errorMsg,
      };
    }
  }

  /**
   * Check SSL/TLS Certificate Expiry
   * @param {string} targetUrl 
   * @returns {Promise<Object>}
   */
  async checkSSLExpiry(targetUrl) {
    try {
      const parsedUrl = new URL(targetUrl);
      if (parsedUrl.protocol !== 'https:') {
        return { valid: false, issuer: 'N/A (HTTP)', daysRemaining: null, expiresAt: null };
      }

      const port = parsedUrl.port || 443;
      return new Promise((resolve) => {
        const socket = tls.connect(
          {
            host: parsedUrl.hostname,
            port: Number(port),
            servername: parsedUrl.hostname,
            timeout: 5000,
          },
          () => {
            const cert = socket.getPeerCertificate();
            socket.end();

            if (!cert || !cert.valid_to) {
              return resolve({ valid: false, issuer: 'Unknown', daysRemaining: null, expiresAt: null });
            }

            const expiresAt = new Date(cert.valid_to);
            const now = new Date();
            const daysRemaining = Math.max(
              0,
              Math.floor((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
            );

            resolve({
              valid: socket.authorized,
              issuer: cert.issuer?.O || cert.issuer?.CN || 'Unknown CA',
              daysRemaining,
              expiresAt,
            });
          }
        );

        socket.on('error', () => {
          resolve({ valid: false, issuer: 'Error', daysRemaining: null, expiresAt: null });
        });

        socket.on('timeout', () => {
          socket.destroy();
          resolve({ valid: false, issuer: 'Timeout', daysRemaining: null, expiresAt: null });
        });
      });
    } catch {
      return { valid: false, issuer: 'Invalid URL', daysRemaining: null, expiresAt: null };
    }
  }
}

export const probeService = new ProbeService();

