import mongoose from 'mongoose';

const dailyUptimeSchema = new mongoose.Schema(
  {
    monitorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Monitor',
      required: true,
      index: true,
    },
    date: {
      type: String, // YYYY-MM-DD (UTC)
      required: true,
    },
    totalChecks: {
      type: Number,
      default: 0,
    },
    upChecks: {
      type: Number,
      default: 0,
    },
    downChecks: {
      type: Number,
      default: 0,
    },
    coldBootChecks: {
      type: Number,
      default: 0,
    },
    totalLatencyMs: {
      type: Number,
      default: 0,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      expires: 7776000, // 90-day retention
    },
  },
  { timestamps: true }
);

dailyUptimeSchema.index({ monitorId: 1, date: 1 }, { unique: true });

export default mongoose.model('DailyUptime', dailyUptimeSchema);
