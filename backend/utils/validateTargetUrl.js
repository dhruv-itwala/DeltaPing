import net from 'net';

const PRIVATE_HOSTNAMES = new Set(['localhost', 'localhost.localdomain', 'metadata.google.internal']);

function isPrivateIPv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return false;
  const [a, b] = parts;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

function isPrivateIPv6(ip) {
  const lower = ip.toLowerCase();
  return (
    lower === '::1' ||
    lower === '::' ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('fe80:')
  );
}

/**
 * Normalize and validate a monitor target URL.
 * Blocks cloud metadata endpoints always, and private/loopback targets in production.
 */
export function validateTargetUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { valid: false, error: 'Target URL is required' };
  }

  let formatted = rawUrl.trim();
  if (!/^https?:\/\//i.test(formatted)) {
    formatted = `https://${formatted}`;
  }

  let parsed;
  try {
    parsed = new URL(formatted);
  } catch {
    return { valid: false, error: 'Please enter a valid HTTP or HTTPS URL' };
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return { valid: false, error: 'Only HTTP and HTTPS protocols are supported' };
  }

  const host = parsed.hostname.toLowerCase();
  if (host === '169.254.169.254' || host === 'metadata.google.internal') {
    return { valid: false, error: 'Target host is restricted' };
  }

  if (process.env.NODE_ENV === 'production') {
    if (PRIVATE_HOSTNAMES.has(host)) {
      return { valid: false, error: 'Private or localhost targets cannot be monitored in production' };
    }
    const ipType = net.isIP(host);
    if ((ipType === 4 && isPrivateIPv4(host)) || (ipType === 6 && isPrivateIPv6(host))) {
      return { valid: false, error: 'Private IP ranges cannot be monitored in production' };
    }
  }

  return { valid: true, url: parsed.toString() };
}

/**
 * Validate a raw hostname or domain (for TCP / DNS probes).
 */
export function validateTargetHost(rawHost) {
  if (!rawHost || typeof rawHost !== 'string') {
    return { valid: false, error: 'Target hostname or IP is required' };
  }

  let host = rawHost.trim();
  if (/^https?:\/\//i.test(host)) {
    try {
      host = new URL(host).hostname;
    } catch {
      return { valid: false, error: 'Invalid target hostname' };
    }
  } else {
    host = host.split('/')[0].split(':')[0].trim();
  }

  if (!host || /\s/.test(host)) {
    return { valid: false, error: 'Please enter a valid hostname or IP address' };
  }

  const lower = host.toLowerCase();
  if (lower === '169.254.169.254' || lower === 'metadata.google.internal') {
    return { valid: false, error: 'Target host is restricted' };
  }

  if (process.env.NODE_ENV === 'production') {
    if (PRIVATE_HOSTNAMES.has(lower)) {
      return { valid: false, error: 'Private or localhost targets cannot be monitored in production' };
    }
    const ipType = net.isIP(lower);
    if ((ipType === 4 && isPrivateIPv4(lower)) || (ipType === 6 && isPrivateIPv6(lower))) {
      return { valid: false, error: 'Private IP ranges cannot be monitored in production' };
    }
  }

  return { valid: true, host: lower };
}

