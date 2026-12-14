import type { Customer, RoomParams } from './hotelData';
import type { PricingOffer } from '@/app/lib/pricingOffer';
import type { AppliedPromotionSummary } from '@/app/types/events';

export interface ReservationExtraDetail {
  name: string;
  unitPrice: number;
  qty: number;
  total: number;
  paidOnSite: boolean;
}

export interface ReservationCurrencyInfo {
  code: string;
  symbol: string;
  totalConverted?: number;
}

export interface EmailReceiptSummary {
  userSent: boolean;
  adminSent: boolean;
  mode: 'smtp' | 'resend' | 'outbox';
  userEmail: string;
  adminEmail: string;
  sentAt: string;
  userMessageId?: string;
  adminMessageId?: string;
  errors?: string[];
}

export type ReservationStatus = 'confirmed' | 'pending' | 'cancelled' | 'completed';

export type PaymentStatus = 'unpaid' | 'partial' | 'paid';

export type WhatsAppDeliveryStatus = 'accepted' | 'sent' | 'delivered' | 'read' | 'failed';

export interface WhatsAppNotificationSummary {
  configured: boolean;
  sent: boolean;
  provider: 'meta-cloud-api';
  messageId?: string;
  sentAt?: string;
  error?: string;
  channel?: 'text' | 'template';
  deliveryStatus?: WhatsAppDeliveryStatus;
  deliveredAt?: string;
  readAt?: string;
  deliveryError?: string;
}

export interface ReservationPdfDispatchSummary {
  channel: 'email' | 'whatsapp';
  sent: boolean;
  sentAt: string;
  sentBy?: string;
  recipient?: string;
  mode?: string;
  messageId?: string;
  error?: string;
  deliveryStatus?: WhatsAppDeliveryStatus;
  deliveryError?: string;
}

export type WhatsAppWebhookField =
  | 'account_alerts'
  | 'account_review_update'
  | 'account_update'
  | 'calls'
  | 'message_template_quality_update'
  | 'message_template_status_update'
  | 'messages'
  | 'phone_number_name_update'
  | 'phone_number_quality_update'
  | 'security';

export type WhatsAppWebhookEventKind =
  | 'status'
  | 'message'
  | 'call'
  | 'template_status'
  | 'template_quality'
  | 'phone_name'
  | 'phone_quality'
  | 'account_update'
  | 'account_alert'
  | 'account_review'
  | 'security';

export interface WhatsAppWebhookEventRecord {
  id: string;
  field?: WhatsAppWebhookField;
  kind: WhatsAppWebhookEventKind;
  severity?: 'info' | 'success' | 'warning' | 'critical';
  wamid?: string;
  wabaId?: string;
  phoneNumberId?: string;
  displayPhoneNumber?: string;
  fromOrRecipient?: string;
  profileName?: string;
  status?: 'sent' | 'delivered' | 'read' | 'failed';
  eventName?: string;
  templateName?: string;
  templateLanguage?: string;
  messageType?: string;
  preview?: string;
  details?: string;
  reservationNumber?: string;
  signatureVerified: boolean;
  errorDetails?: string;
  eventTimestamp: string;
  receivedAt: string;
}

export interface AdminAuditEntry {
  id: string;
  action:
    | 'booking.created'
    | 'reservation.validated'
    | 'reservation.updated'
    | 'reservation.cancelled'
    | 'reservation.completed'
    | 'reservation.payment_updated'
    | 'reservation.deleted'
    | 'reservation.pdf_exported'
    | 'reservation.pdf_emailed'
    | 'reservation.pdf_whatsapp_sent'
    | 'reservation.whatsapp_manager_notified'
    | 'whatsapp.webhook_status'
    | 'whatsapp.message_received'
    | 'whatsapp.call_received'
    | 'whatsapp.template_event'
    | 'whatsapp.phone_event'
    | 'whatsapp.account_event'
    | 'whatsapp.security_event'
    | 'system.backend_switched'
    | 'system.sqlite_backup_created'
    | 'system.cms_snapshot_to_sqlite'
    | 'system.sqlite_backup_restored'
    | 'system.festive_events_updated';
  reservationNumber?: string;
  actorEmail: string;
  actorRole: 'admin' | 'client' | 'system';
  details?: string;
  metadata?: Record<string, string | number | boolean | null>;
  createdAt: string;
}

export interface StoredReservation {
  id: string;
  reservationNumber: string;
  arrival: string | null;
  departure: string | null;
  nights: number;
  numRooms: number;
  rooms: Record<string, RoomParams>;
  extras: ReservationExtraDetail[];
  customer: Customer;
  total: number;
  subtotalBeforeDiscount?: number;
  appliedPromotion?: AppliedPromotionSummary | null;
  currency?: ReservationCurrencyInfo;
  offer?: PricingOffer | null;
  label?: string;
  note_private?: string;
  specialRequests?: string;
  guestsCount?: number;
  source?: 'web' | 'chatbot_link' | 'jotform_ai_agent' | 'admin';
  idempotencyKey?: string;
  whatsappUrl?: string;
  status: ReservationStatus;
  paymentStatus?: PaymentStatus;
  validatedAt?: string;
  validatedBy?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancellationReason?: string;
  completedAt?: string;
  completedBy?: string;
  emailReceipt?: EmailReceiptSummary;
  whatsappNotification?: WhatsAppNotificationSummary;
  pdfHistory?: ReservationPdfDispatchSummary[];
  createdAt: string;
  updatedAt?: string;
}
