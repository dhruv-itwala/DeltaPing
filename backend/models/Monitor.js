import mongoose from 'mongoose';

const monitorSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Please provide a monitor name'],
      trim: true,
    },
    type: {
      type: String,
      enum: ['http', 'keepalive', 'tcp', 'dns', 'keyword', 'ssl'],
      default: 'keepalive',
      index: true,
    },
    url: {
      type: String,
      required: [true, 'Please provide a target URL or hostname'],
      trim: true,
    },
    port: {
      type: Number,
      default: null,
    },
    dnsRecordType: {
      type: String,
      enum: ['A', 'AAAA', 'CNAME', 'MX', 'TXT'],
      default: 'A',
    },
    dnsExpectedValue: {
      type: String,
      default: null,
    },
    interval: {
      type: Number,
      default: 840, // 840 seconds = 14 minutes (ideal for Render's 15m sleep limit)
    },
    timeout: {
      type: Number,
      default: 15000,
    },
    method: {
      type: String,
      enum: ['GET', 'HEAD', 'POST', 'PUT'],
      default: 'HEAD',
    },
    headers: {
      type: Map,
      of: String,
      default: {},
    },
    body: {
      type: String,
      default: null,
    },
    keyword: {
      type: String,
      default: null,
    },
    expectedStatusCodes: {
      type: [Number],
      default: [200, 201, 204, 301, 302],
    },

    // Anti-Sleep Keep-Alive Features
    isKeepAlive: {
      type: Boolean,
      default: true,
    },
    activeHours: {
      enabled: { type: Boolean, default: false },
      startHour: { type: Number, default: 8 },
      endHour: { type: Number, default: 23 },
      timezone: { type: String, default: 'UTC' },
    },

    // Maintenance Window (suppresses outage alerts during deploys)
    maintenanceUntil: {
      type: Date,
      default: null,
    },

    // Status & Reliability Telemetry
    status: {
      type: String,
      enum: ['UP', 'DOWN', 'PAUSED', 'PENDING'],
      default: 'PENDING',
      index: true,
    },
    retries: {
      type: Number,
      default: 2,
    },
    consecutiveFails: {
      type: Number,
      default: 0,
    },
    lastCheckedAt: {
      type: Date,
      default: null,
    },
    lastStatusChangeAt: {
      type: Date,
      default: Date.now,
    },
    lastStatusCode: {
      type: Number,
      default: null,
    },
    lastLatencyMs: {
      type: Number,
      default: null,
    },
    lastColdBootDetected: {
      type: Boolean,
      default: false,
    },

    // Rolling Uptime Percentages
    uptime24h: {
      type: Number,
      default: 100,
    },
    uptime7d: {
      type: Number,
      default: 100,
    },
    uptime30d: {
      type: Number,
      default: 100,
    },

    // SSL Inspection
    sslLastCheckedAt: {
      type: Date,
      default: null,
    },
    sslInfo: {
      valid: { type: Boolean, default: true },
      issuer: { type: String, default: '' },
      daysRemaining: { type: Number, default: null },
      expiresAt: { type: Date, default: null },
    },

    alertChannels: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AlertChannel',
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

monitorSchema.index({ isActive: 1, status: 1 });

export default mongoose.model('Monitor', monitorSchema);
