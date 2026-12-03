import tls from 'tls';
import net from 'net';
import dns from 'dns';
import { URL } from 'url';

/**
 * Probe Service
 * Multi-protocol synthetic probe runner (HTTP/Keep-Alive, TCP Port, DNS, SSL)
 */
class ProbeService {
  extractHostname(target) {
    try {
      if (/^https?:\/\//i.test(target)) {
        return new URL(target).hostname;
      }
      return target.trim().split('/')[0].split(':')[0];
    } catch {
      return target.trim();
    }
  }

  /**
   * Dispatch probe by monitor protocol type
   */
  async executeProbe(monitor) {
    if (monitor.type === 'tcp') {
      return this.executeTcpProbe(monitor);
    }
    if (monitor.type === 'dns') {
      return this.executeDnsProbe(monitor);
    }
    return this.executeHttpProbe(monitor);
  }

  /**
   * TCP Port Handshake Probe (PostgreSQL 5432, Redis 6379, SSH 22, etc.)
   */
  async executeTcpProbe(monitor) {
    const start = performance.now();
    const host = this.extractHostname(monitor.url);
    const port = Number(monitor.port || 80);
    const timeoutMs = Number(monitor.timeout || 10000);

    return new Promise((resolve) => {
      let settled = false;
      const socket = net.createConnection({ host, port });
      socket.setTimeout(timeoutMs);

      const finish = (result) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        resolve(result);
      };

      socket.on('connect', () => {
        const latencyMs = Math.round(performance.now() - start);
        finish({
          status: 'UP',
          statusCode: port,
          latencyMs,
          isColdBoot: false,
          errorMessage: null,
        });
      });

      socket.on('timeout', () => {
        const latencyMs = Math.round(performance.now() - start);
        finish({
          status: 'DOWN',
          statusCode: null,
          latencyMs,
          isColdBoot: false,
          errorMessage: `TCP connection to ${host}:${port} timed out after ${timeoutMs}ms`,
        });
      });

      socket.on('error', (err) => {
        const latencyMs = Math.round(performance.now() - start);
        finish({
          status: 'DOWN',
          statusCode: null,
          latencyMs,
          isColdBoot: false,
          errorMessage: err.message || `TCP connection refused on ${host}:${port}`,
        });
      });
    });
  }

  /**
   * DNS Resolution Probe (A, AAAA, CNAME, MX, TXT)
   */
  async executeDnsProbe(monitor) {
    const start = performance.now();
    const host = this.extractHostname(monitor.url);
    const recordType = monitor.dnsRecordType || 'A';

    try {
      const records = await dns.promises.resolve(host, recordType);
      const latencyMs = Math.round(performance.now() - start);

      const flatRecords = records.map((r) =>
        typeof r === 'string' ? r : r.exchange ? `${r.priority} ${r.exchange}` : JSON.stringify(r)
      );

      if (monitor.dnsExpectedValue) {
        const matched = flatRecords.some((rec) =>
          rec.toLowerCase().includes(monitor.dnsExpectedValue.trim().toLowerCase())
        );
        if (!matched) {
          return {
            status: 'DOWN',
            statusCode: 0,
            latencyMs,
            isColdBoot: false,
            errorMessage: `DNS ${recordType} record mismatch. Found: ${flatRecords.join(', ')}`,
          };
        }
      }

      return {
        status: 'UP',
        statusCode: flatRecords.length,
        latencyMs,
        isColdBoot: false,
        errorMessage: null,
      };
    } catch (err) {
      const latencyMs = Math.round(performance.now() - start);
      return {
        status: 'DOWN',
        statusCode: null,
        latencyMs,
        isColdBoot: false,
        errorMessage: `DNS ${recordType} lookup failed for ${host}: ${err.code || err.message}`,
      };
    }
  }

  /**
   * HTTP / HTTPS Keep-Alive & Keyword Probe
   */
  async executeHttpProbe(monitor) {
    const start = performance.now();
    let isColdBoot = false;

    try {
      const headers = {
        'User-Agent': 'DeltaPing-KeepAlive/1.0 (+https://github.com/Dhruv-Itwala/DeltaPing)',
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
        Accept: '*/*',
      };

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
        if (!headers['Content-Type'] && !headers['content-type']) {
          headers['Content-Type'] = 'application/json';
        }
      }

      const response = await fetch(monitor.url, requestOptions);
      const latencyMs = Math.round(performance.now() - start);

      if (latencyMs >= 18000 && response.ok) {
        isColdBoot = true;
      }

      const expectedCodes =
        monitor.expectedStatusCodes && monitor.expectedStatusCodes.length > 0
          ? monitor.expectedStatusCodes
          : [200, 201, 204, 301, 302];
      const isStatusExpected = expectedCodes.includes(response.status);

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
