import mongoose from 'mongoose';

const alertChannelSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ['email', 'discord', 'telegram', 'slack', 'webhook'],
      required: true,
    },
    config: {
      emailAddress: { type: String, default: '' },
      webhookUrl: { type: String, default: '' },
      botToken: { type: String, default: '' },
      chatId: { type: String, default: '' },
      customHeaders: { type: Map, of: String, default: {} },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

export default mongoose.model('AlertChannel', alertChannelSchema);

