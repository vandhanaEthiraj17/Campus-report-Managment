import { Schema, model, Document, Types } from 'mongoose';

export type WhatsAppNotificationType =
  | 'COMPLAINT_SUBMITTED'
  | 'COMPLAINT_ASSIGNED'
  | 'TECHNICIAN_ASSIGNED'
  | 'COMPLAINT_IN_PROGRESS'
  | 'STATUS_IN_PROGRESS'
  | 'COMPLAINT_RESOLVED'
  | 'STATUS_COMPLETED'
  | 'COMPLAINT_CLOSED'
  | 'STATUS_CLOSED'
  | 'COMPLAINT_REOPENED'
  | 'EMERGENCY_ALERT'
  | 'URGENT_ALERT'
  | 'SLA_BREACH_ALERT';

export type WhatsAppDeliveryStatus =
  | 'QUEUED'
  | 'SENT'
  | 'DELIVERED'
  | 'READ'
  | 'FAILED'
  | 'UNCONFIGURED_CREDENTIALS'
  | 'OPTED_OUT';

export interface IWhatsAppNotification extends Document {
  notificationId: string;
  complaintId?: Types.ObjectId;
  ticketId: string;
  recipientPhone: string;
  recipientRole: string;
  recipientUserId?: Types.ObjectId;
  recipientName: string;
  notificationType: WhatsAppNotificationType;
  channel: 'WHATSAPP_CLOUD_API';
  templateName: string;
  templateLanguage: string;
  templateVariables: string[];
  messageBody: string;
  providerMessageId?: string;
  status: WhatsAppDeliveryStatus;
  failureReason?: string;
  attempts: number;
  lastAttemptAt: Date;
  sentAt?: Date;
  deliveredAt?: Date;
  readAt?: Date;
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

const whatsAppNotificationSchema = new Schema<IWhatsAppNotification>(
  {
    notificationId: { type: String, required: true, unique: true, index: true },
    complaintId: { type: Schema.Types.ObjectId, ref: 'Complaint', index: true },
    ticketId: { type: String, required: true, index: true },
    recipientPhone: { type: String, required: true, index: true },
    recipientRole: { type: String, required: true },
    recipientUserId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    recipientName: { type: String, required: true },
    notificationType: {
      type: String,
      required: true,
      enum: [
        'COMPLAINT_SUBMITTED',
        'COMPLAINT_ASSIGNED',
        'TECHNICIAN_ASSIGNED',
        'COMPLAINT_IN_PROGRESS',
        'STATUS_IN_PROGRESS',
        'COMPLAINT_RESOLVED',
        'STATUS_COMPLETED',
        'COMPLAINT_CLOSED',
        'STATUS_CLOSED',
        'COMPLAINT_REOPENED',
        'EMERGENCY_ALERT',
        'URGENT_ALERT',
        'SLA_BREACH_ALERT',
      ],
      index: true,
    },
    channel: { type: String, default: 'WHATSAPP_CLOUD_API' },
    templateName: { type: String, required: true },
    templateLanguage: { type: String, default: 'en' },
    templateVariables: [{ type: String }],
    messageBody: { type: String, required: true },
    providerMessageId: { type: String, sparse: true, index: true },
    status: {
      type: String,
      required: true,
      enum: [
        'QUEUED',
        'SENT',
        'DELIVERED',
        'READ',
        'FAILED',
        'UNCONFIGURED_CREDENTIALS',
        'OPTED_OUT',
      ],
      default: 'QUEUED',
      index: true,
    },
    failureReason: { type: String },
    attempts: { type: Number, default: 1 },
    lastAttemptAt: { type: Date, default: Date.now },
    sentAt: { type: Date },
    deliveredAt: { type: Date },
    readAt: { type: Date },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

// Compound index for idempotency and duplicate prevention within deduplication windows
whatsAppNotificationSchema.index(
  { ticketId: 1, notificationType: 1, recipientPhone: 1, createdAt: -1 },
  { name: 'idx_whatsapp_idempotency' }
);

export const WhatsAppNotification = model<IWhatsAppNotification>(
  'WhatsAppNotification',
  whatsAppNotificationSchema
);
