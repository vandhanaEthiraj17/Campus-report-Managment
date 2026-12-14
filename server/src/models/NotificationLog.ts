import { Schema, model, Document, Types } from 'mongoose';

export type NotificationChannel = 'SMS' | 'WHATSAPP' | 'IN_APP';

export type UnifiedDeliveryStatus =
  | 'PENDING'
  | 'SENT'
  | 'DELIVERED'
  | 'FAILED'
  | 'SIMULATED';

export type UnifiedNotificationType =
  | 'COMPLAINT_SUBMITTED'
  | 'COMPLAINT_ASSIGNED'
  | 'STATUS_IN_PROGRESS'
  | 'STATUS_RESOLVED'
  | 'STATUS_CLOSED'
  | 'STATUS_REOPENED'
  | 'EMERGENCY_ALERT'
  | 'SLA_BREACH_ALERT'
  | 'OTP_VERIFICATION';

export interface INotificationLog extends Document {
  notificationId: string;
  ticketId?: string;
  complaintId?: Types.ObjectId;
  channel: NotificationChannel;
  recipientPhone?: string;
  recipientPhoneMasked?: string;
  recipientName?: string;
  recipientRole?: string;
  recipientUserId?: Types.ObjectId;
  messageType: UnifiedNotificationType;
  messageBody: string;
  provider: 'TWILIO' | 'META' | 'SYSTEM';
  providerMessageId?: string;
  status: UnifiedDeliveryStatus;
  failureReason?: string;
  attempts: number;
  lastAttemptAt: Date;
  sentAt?: Date;
  deliveredAt?: Date;
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

const notificationLogSchema = new Schema<INotificationLog>(
  {
    notificationId: { type: String, required: true, unique: true, index: true },
    ticketId: { type: String, index: true },
    complaintId: { type: Schema.Types.ObjectId, ref: 'Complaint', index: true },
    channel: {
      type: String,
      required: true,
      enum: ['SMS', 'WHATSAPP', 'IN_APP'],
      index: true,
    },
    recipientPhone: { type: String, index: true },
    recipientPhoneMasked: { type: String },
    recipientName: { type: String },
    recipientRole: { type: String },
    recipientUserId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    messageType: {
      type: String,
      required: true,
      enum: [
        'COMPLAINT_SUBMITTED',
        'COMPLAINT_ASSIGNED',
        'STATUS_IN_PROGRESS',
        'STATUS_RESOLVED',
        'STATUS_CLOSED',
        'STATUS_REOPENED',
        'EMERGENCY_ALERT',
        'SLA_BREACH_ALERT',
        'OTP_VERIFICATION',
      ],
      index: true,
    },
    messageBody: { type: String, required: true },
    provider: {
      type: String,
      required: true,
      enum: ['TWILIO', 'META', 'SYSTEM'],
      default: 'TWILIO',
    },
    providerMessageId: { type: String, sparse: true, index: true },
    status: {
      type: String,
      required: true,
      enum: ['PENDING', 'SENT', 'DELIVERED', 'FAILED', 'SIMULATED'],
      default: 'PENDING',
      index: true,
    },
    failureReason: { type: String },
    attempts: { type: Number, default: 1 },
    lastAttemptAt: { type: Date, default: Date.now },
    sentAt: { type: Date },
    deliveredAt: { type: Date },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

// Idempotency compound index
notificationLogSchema.index(
  { ticketId: 1, messageType: 1, channel: 1, recipientPhone: 1, createdAt: -1 },
  { name: 'idx_notification_dedup' }
);

export const NotificationLog = model<INotificationLog>(
  'NotificationLog',
  notificationLogSchema
);
