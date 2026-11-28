import mongoose, { Document, Schema, Types } from 'mongoose';

export type NotificationType =
  | 'match_live'
  | 'match_completed'
  | 'tournament_approved'
  | 'tournament_rejected'
  | 'scorer_assigned'
  | 'system';

export interface INotification extends Document {
  recipientRole: 'all' | 'organiser' | 'scorer' | 'viewer' | 'admin';
  recipientUser?: Types.ObjectId | null;
  title: string;
  message: string;
  type: NotificationType;
  link: string;
  readBy: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    recipientRole: {
      type: String,
      enum: ['all', 'organiser', 'scorer', 'viewer', 'admin'],
      default: 'all',
    },
    recipientUser: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 260 },
    type: {
      type: String,
      enum: [
        'match_live',
        'match_completed',
        'tournament_approved',
        'tournament_rejected',
        'scorer_assigned',
        'system',
      ],
      default: 'system',
    },
    link: { type: String, trim: true, default: '/' },
    readBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

notificationSchema.index({ createdAt: -1 });
notificationSchema.index({ recipientUser: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);
