import mongoose from 'mongoose';

const heartbeatSchema = new mongoose.Schema({
  monitorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Monitor',
    required: true,
    index: true,
  },
  status: {
    type: String,
    enum: ['UP', 'DOWN'],
    required: true,
  },
  statusCode: {
    type: Number,
    default: null,
  },
  latencyMs: {
    type: Number,
    required: true,
  },
  isColdBoot: {
    type: Boolean,
    default: false,
  },
  errorMessage: {
    type: String,
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: true,
    expires: 2592000, // 30 days TTL: MongoDB auto-drops records older than 30 days
  },
});

export default mongoose.model('Heartbeat', heartbeatSchema);

