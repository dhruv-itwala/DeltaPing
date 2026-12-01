import mongoose from 'mongoose';

const statusPageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      default: '',
    },
    logoUrl: {
      type: String,
      default: '',
    },
    monitors: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Monitor',
      },
    ],
    isPublic: {
      type: Boolean,
      default: true,
    },
    customDomain: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

export default mongoose.model('StatusPage', statusPageSchema);

