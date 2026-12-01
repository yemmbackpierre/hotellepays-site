import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import {
  appendAuditLog,
  readReservationsFromFile,
  updateReservationRecord,
} from '@/app/lib/reservationsStore.server';
import { normalizeWhatsAppPhoneNumber } from '@/app/lib/whatsapp.server';
import type {
  WhatsAppWebhookEventRecord,
  WhatsAppWebhookField,
} from '@/app/types/reservation';

export const SUBSCRIBED_WHATSAPP_WEBHOOK_FIELDS: readonly WhatsAppWebhookField[] = [
  'account_alerts',
  'account_review_update',
  'account_update',
  'calls',
  'message_template_quality_update',
  'message_template_status_update',
  'messages',
  'phone_number_name_update',
  'phone_number_quality_update',
  'security',
] as const;

const WEBHOOK_EVENTS_FILE_PATH = path.join(
  process.cwd(),
  'app',
  'data',
  'whatsapp-webhook-events.json'
);

let webhookEventsQueue: Promise<void> = Promise.resolve();

function enqueueWebhookEventWrite<T>(fn: () => Promise<T>): Promise<T> {
  const next = webhookEventsQueue.then(fn, fn);
  webhookEventsQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getWhatsAppWebhookVerifyTokenMeta(): {
  token: string;
  source: 'env' | 'derived' | 'ephemeral';
} {
  const envToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim();
  if (envToken) {
    return { token: envToken, source: 'env' };
  }

  const sessionSecret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (sessionSecret) {
    const derived = crypto
      .createHmac('sha256', sessionSecret)
      .update('lepays-whatsapp-webhook-verify-v1')
      .digest('base64url')
      .slice(0, 32);
    return { token: `lp_wa_${derived}`, source: 'derived' };
  }

  const globalAny = globalThis as unknown as { __lepaysWaVerifyToken?: string };
  if (!globalAny.__lepaysWaVerifyToken) {
    globalAny.__lepaysWaVerifyToken = `lp_wa_${crypto.randomBytes(24).toString('base64url')}`;
  }
  return { token: globalAny.__lepaysWaVerifyToken, source: 'ephemeral' };
}

export function verifyWhatsAppWebhookToken(candidate?: string | null): boolean {
  if (!candidate || typeof candidate !== 'string') return false;
  const { token } = getWhatsAppWebhookVerifyTokenMeta();
  return safeEqual(candidate.trim(), token);
}

export function verifyMetaWebhookSignature(
  rawBody: string,
  signatureHeader?: string | null
): { ok: boolean; enforced: boolean; reason?: string } {
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
  if (!appSecret) {
    return { ok: true, enforced: false };
  }

  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return {
      ok: false,
      enforced: true,
      reason: 'En-tête X-Hub-Signature-256 manquant ou mal formé.',
    };
  }

  const receivedHex = signatureHeader.slice('sha256='.length).trim().toLowerCase();
  const expectedHex = crypto
    .createHmac('sha256', appSecret)
    .update(rawBody, 'utf-8')
    .digest('hex')
    .toLowerCase();

  if (!safeEqual(receivedHex, expectedHex)) {
    return {
      ok: false,
      enforced: true,
      reason: 'Signature X-Hub-Signature-256 invalide.',
    };
  }

  return { ok: true, enforced: true };
}

export async function readWhatsAppWebhookEvents(
  limit = 50
): Promise<WhatsAppWebhookEventRecord[]> {
  try {
    const raw = await fs.readFile(WEBHOOK_EVENTS_FILE_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? (parsed as WhatsAppWebhookEventRecord[]) : [];
    return list.slice(0, Math.max(1, limit));
  } catch {
    return [];
  }
}

async function appendWhatsAppWebhookEvents(
  newEvents: WhatsAppWebhookEventRecord[]
): Promise<void> {
  if (newEvents.length === 0) return;
  await enqueueWebhookEventWrite(async () => {
    const existing = await readWhatsAppWebhookEvents(200);
    const merged = [...newEvents, ...existing].slice(0, 200);
    await fs.mkdir(path.dirname(WEBHOOK_EVENTS_FILE_PATH), { recursive: true });
    const tmpPath = `${WEBHOOK_EVENTS_FILE_PATH}.${Date.now()}.${Math.random()
      .toString(36)
      .slice(2)}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(merged, null, 2), 'utf-8');
    await fs.rename(tmpPath, WEBHOOK_EVENTS_FILE_PATH);
  });
}

function maskPhoneForStorage(raw?: string | null): string | undefined {
  const digits = normalizeWhatsAppPhoneNumber(raw);
  if (!digits) return undefined;
  if (digits.length <= 6) return digits;
  return `${digits.slice(0, 3)}••••${digits.slice(-4)}`;
}

function sanitizeText(input: unknown, maxLen = 280): string | undefined {
  if (typeof input !== 'string') return undefined;
  const trimmed = input.replace(/[\u0000-\u001F\u007F]/g, ' ').trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function toIsoFromUnixSeconds(raw?: unknown): string {
  const num = Number(raw);
  if (Number.isFinite(num) && num > 1_000_000_000) {
    return new Date(num * 1000).toISOString();
  }
  return new Date().toISOString();
}

function normalizeWebhookDeliveryStatus(
  raw: unknown
): 'sent' | 'delivered' | 'read' | 'failed' | null {
  if (raw === 'sent' || raw === 'delivered' || raw === 'read' || raw === 'failed') {
    return raw;
  }
  return null;
}

interface MetaWebhookErrorItem {
  code?: number;
  title?: string;
  message?: string;
  error_data?: { details?: string };
}

interface MetaStatusPayload {
  id?: string;
  status?: string;
  timestamp?: string;
  recipient_id?: string;
  errors?: MetaWebhookErrorItem[];
}

interface MetaMessagePayload {
  id?: string;
  from?: string;
  timestamp?: string;
  type?: string;
  text?: { body?: string };
  image?: { caption?: string };
  video?: { caption?: string };
  document?: { filename?: string; caption?: string };
  location?: { name?: string; address?: string };
  reaction?: { emoji?: string };
  button?: { text?: string; payload?: string };
  interactive?: {
    type?: string;
    button_reply?: { id?: string; title?: string };
    list_reply?: { id?: string; title?: string };
  };
}

interface MetaCallPayload {
  id?: string;
  from?: string;
  to?: string;
  event?: string;
  direction?: string;
  status?: string;
  timestamp?: string;
  duration?: number;
  errors?: MetaWebhookErrorItem[];
}

interface MetaChangeValue {
  metadata?: { phone_number_id?: string; display_phone_number?: string };
  contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
  statuses?: MetaStatusPayload[];
  messages?: MetaMessagePayload[];
  calls?: MetaCallPayload[];
  // account_alerts
  entity_type?: string;
  entity_id?: string;
  alert_severity?: string;
  alert_status?: string;
  alert_type?: string;
  alert_description?: string;
  // account_review_update & phone_number_name_update
  decision?: string;
  rejection_reason?: string;
  requested_verified_name?: string;
  display_phone_number?: string;
  // account_update & security & phone_number_quality_update & message_template_status_update
  event?: string;
  phone_number?: string;
  requester?: string;
  current_limit?: string;
  ban_info?: { waba_ban_state?: string; waba_ban_date?: string };
  violation_info?: { violation_type?: string };
  restriction_info?: Array<{ restriction_type?: string; expiration?: string }>;
  // message_template_*
  message_template_id?: string | number;
  message_template_name?: string;
  message_template_language?: string;
  reason?: string;
  disable_info?: { disable_date?: string };
  other_info?: { title?: string; description?: string };
  previous_quality_score?: string;
  new_quality_score?: string;
}

interface MetaWebhookPayload {
  object?: string;
  entry?: Array<{
    id?: string;
    time?: number;
    changes?: Array<{
      field?: string;
      value?: MetaChangeValue;
    }>;
  }>;
}

function formatMetaErrors(errors?: MetaWebhookErrorItem[]): string | undefined {
  if (!Array.isArray(errors) || errors.length === 0) return undefined;
  return errors
    .map(
      (e) =>
        `${e.code ? `[${e.code}] ` : ''}${
          e.error_data?.details || e.message || e.title || 'Erreur WhatsApp'
        }`
    )
    .join(' ; ')
    .slice(0, 300);
}

function extractMessagePreview(msg: MetaMessagePayload, msgType: string): string {
  return (
    sanitizeText(msg?.text?.body, 280) ||
    sanitizeText(msg?.button?.text || msg?.button?.payload, 180) ||
    sanitizeText(
      msg?.interactive?.button_reply?.title || msg?.interactive?.list_reply?.title,
      180
    ) ||
    sanitizeText(msg?.image?.caption || msg?.video?.caption, 180) ||
    sanitizeText(msg?.document?.caption || msg?.document?.filename, 180) ||
    sanitizeText(msg?.location?.name || msg?.location?.address, 180) ||
    (msg?.reaction?.emoji ? `Réaction ${sanitizeText(msg.reaction.emoji, 16)}` : undefined) ||
    `[Message ${msgType}]`
  );
}

export interface ProcessWhatsAppWebhookResult {
  ok: boolean;
  processedStatuses: number;
  processedMessages: number;
  processedCalls: number;
  processedTemplateEvents: number;
  processedPhoneEvents: number;
  processedAccountEvents: number;
  processedSecurityEvents: number;
  totalProcessed: number;
  ignoredReason?: string;
}

export async function processWhatsAppWebhookPayload(
  payload: unknown,
  signatureVerified: boolean
): Promise<ProcessWhatsAppWebhookResult> {
  if (!payload || typeof payload !== 'object') {
    return {
      ok: false,
      processedStatuses: 0,
      processedMessages: 0,
      processedCalls: 0,
      processedTemplateEvents: 0,
      processedPhoneEvents: 0,
      processedAccountEvents: 0,
      processedSecurityEvents: 0,
      totalProcessed: 0,
      ignoredReason: 'Corps JSON invalide.',
    };
  }

  const root = payload as MetaWebhookPayload;
  if (root.object !== 'whatsapp_business_account') {
    return {
      ok: false,
      processedStatuses: 0,
      processedMessages: 0,
      processedCalls: 0,
      processedTemplateEvents: 0,
      processedPhoneEvents: 0,
      processedAccountEvents: 0,
      processedSecurityEvents: 0,
      totalProcessed: 0,
      ignoredReason: `Objet webhook non pris en charge (${String(root.object || 'inconnu')}).`,
    };
  }

  const entries = Array.isArray(root.entry) ? root.entry : [];
  const reservations = await readReservationsFromFile();
  const eventsToStore: WhatsAppWebhookEventRecord[] = [];
  let processedStatuses = 0;
  let processedMessages = 0;
  let processedCalls = 0;
  let processedTemplateEvents = 0;
  let processedPhoneEvents = 0;
  let processedAccountEvents = 0;
  let processedSecurityEvents = 0;

  for (const entry of entries) {
    const wabaId = sanitizeText(entry?.id, 40);
    const entryTimestamp = toIsoFromUnixSeconds(entry?.time);
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];

    for (const change of changes) {
      const field = sanitizeText(change?.field, 64);
      const value = change?.value;
      if (!field || !value || typeof value !== 'object') continue;

      const phoneNumberId = sanitizeText(value.metadata?.phone_number_id, 40);
      const displayPhoneNumber = sanitizeText(
        value.display_phone_number || value.metadata?.display_phone_number || value.phone_number,
        32
      );
      const nowIso = new Date().toISOString();

      switch (field) {
        case 'messages': {
          const contacts = Array.isArray(value.contacts) ? value.contacts : [];
          const statuses = Array.isArray(value.statuses) ? value.statuses : [];
          const messages = Array.isArray(value.messages) ? value.messages : [];

          for (const st of statuses) {
            const deliveryStatus = normalizeWebhookDeliveryStatus(st?.status);
            const wamid = sanitizeText(st?.id, 128);
            if (!deliveryStatus || !wamid) continue;

            const eventTs = toIsoFromUnixSeconds(st.timestamp);
            const errorText = formatMetaErrors(st.errors);
            let matchedReservationNumber: string | undefined;

            for (const resv of reservations) {
              let touched = false;
              const patch: {
                whatsappNotification?: typeof resv.whatsappNotification;
                pdfHistory?: typeof resv.pdfHistory;
              } = {};

              if (resv.whatsappNotification?.messageId === wamid) {
                matchedReservationNumber = resv.reservationNumber;
                touched = true;
                patch.whatsappNotification = {
                  ...resv.whatsappNotification,
                  deliveryStatus,
                  ...(deliveryStatus === 'delivered' ? { deliveredAt: eventTs } : {}),
                  ...(deliveryStatus === 'read' ? { readAt: eventTs } : {}),
                  ...(deliveryStatus === 'failed'
                    ? {
                        sent: false,
                        deliveryError: errorText || 'Échec signalé par Meta Webhook.',
                      }
                    : {}),
                };
              }

              if (
                Array.isArray(resv.pdfHistory) &&
                resv.pdfHistory.some((p) => p.messageId === wamid)
              ) {
                matchedReservationNumber = resv.reservationNumber;
                touched = true;
                patch.pdfHistory = resv.pdfHistory.map((p) =>
                  p.messageId === wamid
                    ? {
                        ...p,
                        deliveryStatus,
                        ...(deliveryStatus === 'failed'
                          ? {
                              sent: false,
                              deliveryError: errorText || 'Échec signalé par Meta Webhook.',
                            }
                          : {}),
                      }
                    : p
                );
              }

              if (touched) {
                await updateReservationRecord(resv.reservationNumber, patch);
                await appendAuditLog({
                  action: 'whatsapp.webhook_status',
                  reservationNumber: resv.reservationNumber,
                  actorEmail: 'meta-whatsapp-webhook',
                  actorRole: 'system',
                  details: errorText
                    ? `Webhook WhatsApp (${deliveryStatus}) pour ${wamid} : ${errorText}`
                    : `Statut de livraison WhatsApp mis à jour via webhook : ${deliveryStatus}.`,
                  metadata: {
                    wamid,
                    deliveryStatus,
                    signatureVerified,
                  },
                }).catch(() => {});
              }
            }

            eventsToStore.push({
              id: uuidv4(),
              field: 'messages',
              kind: 'status',
              severity: deliveryStatus === 'failed' ? 'critical' : 'info',
              wamid,
              ...(wabaId ? { wabaId } : {}),
              phoneNumberId,
              ...(displayPhoneNumber ? { displayPhoneNumber } : {}),
              fromOrRecipient: maskPhoneForStorage(st.recipient_id),
              status: deliveryStatus,
              reservationNumber: matchedReservationNumber,
              signatureVerified,
              ...(errorText ? { errorDetails: errorText } : {}),
              eventTimestamp: eventTs,
              receivedAt: nowIso,
            });
            processedStatuses += 1;
          }

          for (const msg of messages) {
            const wamid = sanitizeText(msg?.id, 128);
            const fromDigits = normalizeWhatsAppPhoneNumber(msg?.from);
            if (!wamid && !fromDigits) continue;

            const matchingContact = contacts.find(
              (c) => normalizeWhatsAppPhoneNumber(c?.wa_id) === fromDigits
            );
            const profileName = sanitizeText(matchingContact?.profile?.name, 80);
            const msgType = sanitizeText(msg?.type, 32) || 'unknown';
            const preview = extractMessagePreview(msg, msgType);

            let matchedReservationNumber: string | undefined;
            if (fromDigits) {
              const matchingRes = reservations.find(
                (r) => normalizeWhatsAppPhoneNumber(r.customer?.phone) === fromDigits
              );
              if (matchingRes) {
                matchedReservationNumber = matchingRes.reservationNumber;
                await appendAuditLog({
                  action: 'whatsapp.message_received',
                  reservationNumber: matchingRes.reservationNumber,
                  actorEmail: profileName || maskPhoneForStorage(fromDigits) || 'whatsapp-client',
                  actorRole: 'client',
                  details: `Message WhatsApp reçu (${msgType}) : ${preview}`,
                  metadata: {
                    ...(wamid ? { wamid } : {}),
                    msgType,
                    signatureVerified,
                  },
                }).catch(() => {});
              }
            }

            eventsToStore.push({
              id: uuidv4(),
              field: 'messages',
              kind: 'message',
              severity: 'info',
              ...(wamid ? { wamid } : {}),
              ...(wabaId ? { wabaId } : {}),
              phoneNumberId,
              ...(displayPhoneNumber ? { displayPhoneNumber } : {}),
              fromOrRecipient: maskPhoneForStorage(fromDigits),
              ...(profileName ? { profileName } : {}),
              messageType: msgType,
              preview,
              ...(matchedReservationNumber ? { reservationNumber: matchedReservationNumber } : {}),
              signatureVerified,
              eventTimestamp: toIsoFromUnixSeconds(msg?.timestamp),
              receivedAt: nowIso,
            });
            processedMessages += 1;
          }
          break;
        }

        case 'calls': {
          const calls = Array.isArray(value.calls) ? value.calls : [];
          const contacts = Array.isArray(value.contacts) ? value.contacts : [];

          for (const call of calls) {
            const callId = sanitizeText(call?.id, 128);
            const callEvent = sanitizeText(call?.event, 32) || 'call';
            const callStatus = sanitizeText(call?.status, 32);
            const direction = sanitizeText(call?.direction, 32);
            const peerRaw =
              direction === 'BUSINESS_INITIATED' ? call?.to || call?.from : call?.from || call?.to;
            const peerDigits = normalizeWhatsAppPhoneNumber(peerRaw);
            const errorText = formatMetaErrors(call?.errors);

            const matchingContact = peerDigits
              ? contacts.find((c) => normalizeWhatsAppPhoneNumber(c?.wa_id) === peerDigits)
              : undefined;
            const profileName = sanitizeText(matchingContact?.profile?.name, 80);

            const durationPart =
              typeof call?.duration === 'number' && Number.isFinite(call.duration)
                ? ` · ${Math.max(0, Math.round(call.duration))}s`
                : '';
            const summary = [
              direction || 'Appel',
              callEvent,
              callStatus || undefined,
            ]
              .filter(Boolean)
              .join(' · ')
              .concat(durationPart);

            let matchedReservationNumber: string | undefined;
            if (peerDigits) {
              const matchingRes = reservations.find(
                (r) => normalizeWhatsAppPhoneNumber(r.customer?.phone) === peerDigits
              );
              if (matchingRes) {
                matchedReservationNumber = matchingRes.reservationNumber;
              }
            }

            await appendAuditLog({
              action: 'whatsapp.call_received',
              reservationNumber: matchedReservationNumber || 'WHATSAPP-SYSTEM',
              actorEmail:
                profileName || maskPhoneForStorage(peerDigits) || 'meta-whatsapp-webhook',
              actorRole: matchedReservationNumber ? 'client' : 'system',
              details: `Appel WhatsApp (${summary})${errorText ? ` — ${errorText}` : ''}`,
              metadata: {
                ...(callId ? { callId } : {}),
                callEvent,
                ...(callStatus ? { callStatus } : {}),
                ...(direction ? { direction } : {}),
                signatureVerified,
              },
            }).catch(() => {});

            eventsToStore.push({
              id: uuidv4(),
              field: 'calls',
              kind: 'call',
              severity: errorText || callStatus === 'FAILED' ? 'warning' : 'info',
              ...(callId ? { wamid: callId } : {}),
              ...(wabaId ? { wabaId } : {}),
              phoneNumberId,
              ...(displayPhoneNumber ? { displayPhoneNumber } : {}),
              fromOrRecipient: maskPhoneForStorage(peerDigits),
              ...(profileName ? { profileName } : {}),
              eventName: callStatus ? `${callEvent} (${callStatus})` : callEvent,
              preview: summary,
              ...(matchedReservationNumber ? { reservationNumber: matchedReservationNumber } : {}),
              ...(errorText ? { errorDetails: errorText } : {}),
              signatureVerified,
              eventTimestamp: toIsoFromUnixSeconds(call?.timestamp),
              receivedAt: nowIso,
            });
            processedCalls += 1;
          }
          break;
        }

        case 'message_template_status_update': {
          const eventName = sanitizeText(value.event, 48) || 'UPDATED';
          const templateName = sanitizeText(value.message_template_name, 120);
          const templateLanguage = sanitizeText(value.message_template_language, 24);
          const templateId = sanitizeText(
            value.message_template_id !== undefined ? String(value.message_template_id) : undefined,
            48
          );
          const reason =
            sanitizeText(value.reason, 220) ||
            sanitizeText(value.other_info?.description || value.other_info?.title, 220) ||
            sanitizeText(value.disable_info?.disable_date, 80);

          const upper = eventName.toUpperCase();
          const severity: WhatsAppWebhookEventRecord['severity'] =
            upper === 'REJECTED' || upper === 'DISABLED'
              ? 'critical'
              : upper === 'PAUSED' || upper === 'FLAGGED' || upper === 'LIMIT_EXCEEDED'
              ? 'warning'
              : upper === 'APPROVED' || upper === 'REINSTATED'
              ? 'success'
              : 'info';

          const preview = `Modèle ${templateName || templateId || '—'}${
            templateLanguage ? ` (${templateLanguage})` : ''
          } : ${eventName}`;

          await appendAuditLog({
            action: 'whatsapp.template_event',
            reservationNumber: 'WHATSAPP-SYSTEM',
            actorEmail: 'meta-whatsapp-webhook',
            actorRole: 'system',
            details: reason ? `${preview} — ${reason}` : preview,
            metadata: {
              field: 'message_template_status_update',
              eventName,
              ...(templateName ? { templateName } : {}),
              ...(templateLanguage ? { templateLanguage } : {}),
              signatureVerified,
            },
          }).catch(() => {});

          eventsToStore.push({
            id: uuidv4(),
            field: 'message_template_status_update',
            kind: 'template_status',
            severity,
            ...(wabaId ? { wabaId } : {}),
            eventName,
            ...(templateName ? { templateName } : {}),
            ...(templateLanguage ? { templateLanguage } : {}),
            preview,
            ...(reason ? { details: reason } : {}),
            signatureVerified,
            eventTimestamp: entryTimestamp,
            receivedAt: nowIso,
          });
          processedTemplateEvents += 1;
          break;
        }

        case 'message_template_quality_update': {
          const prevScore = sanitizeText(value.previous_quality_score, 24) || 'UNKNOWN';
          const newScore = sanitizeText(value.new_quality_score, 24) || 'UNKNOWN';
          const templateName = sanitizeText(value.message_template_name, 120);
          const templateLanguage = sanitizeText(value.message_template_language, 24);
          const upper = newScore.toUpperCase();
          const severity: WhatsAppWebhookEventRecord['severity'] =
            upper === 'RED'
              ? 'critical'
              : upper === 'YELLOW'
              ? 'warning'
              : upper === 'GREEN'
              ? 'success'
              : 'info';

          const eventName = `${prevScore} → ${newScore}`;
          const preview = `Qualité modèle ${templateName || '—'}${
            templateLanguage ? ` (${templateLanguage})` : ''
          } : ${eventName}`;

          await appendAuditLog({
            action: 'whatsapp.template_event',
            reservationNumber: 'WHATSAPP-SYSTEM',
            actorEmail: 'meta-whatsapp-webhook',
            actorRole: 'system',
            details: preview,
            metadata: {
              field: 'message_template_quality_update',
              previousQuality: prevScore,
              newQuality: newScore,
              ...(templateName ? { templateName } : {}),
              signatureVerified,
            },
          }).catch(() => {});

          eventsToStore.push({
            id: uuidv4(),
            field: 'message_template_quality_update',
            kind: 'template_quality',
            severity,
            ...(wabaId ? { wabaId } : {}),
            eventName,
            ...(templateName ? { templateName } : {}),
            ...(templateLanguage ? { templateLanguage } : {}),
            preview,
            signatureVerified,
            eventTimestamp: entryTimestamp,
            receivedAt: nowIso,
          });
          processedTemplateEvents += 1;
          break;
        }

        case 'phone_number_name_update': {
          const decision = sanitizeText(value.decision, 32) || 'UPDATED';
          const verifiedName = sanitizeText(value.requested_verified_name, 120);
          const rejectionReason = sanitizeText(value.rejection_reason, 220);
          const upper = decision.toUpperCase();
          const severity: WhatsAppWebhookEventRecord['severity'] =
            upper === 'REJECTED'
              ? 'critical'
              : upper === 'EXPIRED'
              ? 'warning'
              : upper === 'APPROVED'
              ? 'success'
              : 'info';

          const preview = `Nom vérifié ${displayPhoneNumber || 'numéro'} : ${decision}${
            verifiedName ? ` (${verifiedName})` : ''
          }`;

          await appendAuditLog({
            action: 'whatsapp.phone_event',
            reservationNumber: 'WHATSAPP-SYSTEM',
            actorEmail: 'meta-whatsapp-webhook',
            actorRole: 'system',
            details: rejectionReason ? `${preview} — ${rejectionReason}` : preview,
            metadata: {
              field: 'phone_number_name_update',
              decision,
              ...(verifiedName ? { verifiedName } : {}),
              signatureVerified,
            },
          }).catch(() => {});

          eventsToStore.push({
            id: uuidv4(),
            field: 'phone_number_name_update',
            kind: 'phone_name',
            severity,
            ...(wabaId ? { wabaId } : {}),
            ...(displayPhoneNumber ? { displayPhoneNumber } : {}),
            eventName: decision,
            preview,
            ...(rejectionReason ? { details: rejectionReason } : {}),
            signatureVerified,
            eventTimestamp: entryTimestamp,
            receivedAt: nowIso,
          });
          processedPhoneEvents += 1;
          break;
        }

        case 'phone_number_quality_update': {
          const eventName = sanitizeText(value.event, 48) || 'UPDATED';
          const currentLimit = sanitizeText(value.current_limit, 48);
          const upper = eventName.toUpperCase();
          const severity: WhatsAppWebhookEventRecord['severity'] =
            upper === 'FLAGGED' || upper === 'TIER_DOWNGRADE'
              ? 'critical'
              : upper === 'UNFLAGGED' || upper === 'TIER_UPGRADE' || upper === 'THROUGHPUT_UPGRADE'
              ? 'success'
              : 'info';

          const preview = `Qualité numéro ${displayPhoneNumber || '—'} : ${eventName}${
            currentLimit ? ` · Limite ${currentLimit}` : ''
          }`;

          await appendAuditLog({
            action: 'whatsapp.phone_event',
            reservationNumber: 'WHATSAPP-SYSTEM',
            actorEmail: 'meta-whatsapp-webhook',
            actorRole: 'system',
            details: preview,
            metadata: {
              field: 'phone_number_quality_update',
              eventName,
              ...(currentLimit ? { currentLimit } : {}),
              signatureVerified,
            },
          }).catch(() => {});

          eventsToStore.push({
            id: uuidv4(),
            field: 'phone_number_quality_update',
            kind: 'phone_quality',
            severity,
            ...(wabaId ? { wabaId } : {}),
            ...(displayPhoneNumber ? { displayPhoneNumber } : {}),
            eventName,
            preview,
            ...(currentLimit ? { details: `Limite actuelle : ${currentLimit}` } : {}),
            signatureVerified,
            eventTimestamp: entryTimestamp,
            receivedAt: nowIso,
          });
          processedPhoneEvents += 1;
          break;
        }

        case 'account_update': {
          const eventName = sanitizeText(value.event, 64) || 'UPDATED';
          const banState = sanitizeText(value.ban_info?.waba_ban_state, 64);
          const violationType = sanitizeText(value.violation_info?.violation_type, 120);
          const restrictionSummary = Array.isArray(value.restriction_info)
            ? value.restriction_info
                .map((r) => sanitizeText(r?.restriction_type, 64))
                .filter(Boolean)
                .join(', ')
            : undefined;

          const extraDetails = [
            banState ? `Ban: ${banState}` : undefined,
            violationType ? `Violation: ${violationType}` : undefined,
            restrictionSummary ? `Restriction: ${restrictionSummary}` : undefined,
          ]
            .filter(Boolean)
            .join(' · ');

          const upper = eventName.toUpperCase();
          const severity: WhatsAppWebhookEventRecord['severity'] =
            upper.includes('DISABLED') ||
            upper.includes('VIOLATION') ||
            upper.includes('DELETED') ||
            banState
              ? 'critical'
              : upper.includes('RESTRICTION')
              ? 'warning'
              : upper.includes('VERIFIED')
              ? 'success'
              : 'info';

          const preview = `Compte WABA : ${eventName}${
            displayPhoneNumber ? ` (${displayPhoneNumber})` : ''
          }`;

          await appendAuditLog({
            action: 'whatsapp.account_event',
            reservationNumber: 'WHATSAPP-SYSTEM',
            actorEmail: 'meta-whatsapp-webhook',
            actorRole: 'system',
            details: extraDetails ? `${preview} — ${extraDetails}` : preview,
            metadata: {
              field: 'account_update',
              eventName,
              ...(banState ? { banState } : {}),
              signatureVerified,
            },
          }).catch(() => {});

          eventsToStore.push({
            id: uuidv4(),
            field: 'account_update',
            kind: 'account_update',
            severity,
            ...(wabaId ? { wabaId } : {}),
            ...(displayPhoneNumber ? { displayPhoneNumber } : {}),
            eventName,
            preview,
            ...(extraDetails ? { details: extraDetails } : {}),
            signatureVerified,
            eventTimestamp: entryTimestamp,
            receivedAt: nowIso,
          });
          processedAccountEvents += 1;
          break;
        }

        case 'account_alerts': {
          const alertSeverity = sanitizeText(value.alert_severity, 32) || 'INFO';
          const alertStatus = sanitizeText(value.alert_status, 32);
          const alertType = sanitizeText(value.alert_type, 80) || 'ALERT';
          const alertDescription = sanitizeText(value.alert_description, 260);
          const entityType = sanitizeText(value.entity_type, 32);

          const upperSev = alertSeverity.toUpperCase();
          const severity: WhatsAppWebhookEventRecord['severity'] =
            upperSev === 'CRITICAL'
              ? 'critical'
              : upperSev === 'WARNING'
              ? 'warning'
              : 'info';

          const preview = `Alerte compte [${alertSeverity}] ${alertType}${
            alertStatus ? ` (${alertStatus})` : ''
          }`;
          const details = [entityType ? `Entité : ${entityType}` : undefined, alertDescription]
            .filter(Boolean)
            .join(' — ');

          await appendAuditLog({
            action: 'whatsapp.account_event',
            reservationNumber: 'WHATSAPP-SYSTEM',
            actorEmail: 'meta-whatsapp-webhook',
            actorRole: 'system',
            details: details ? `${preview} — ${details}` : preview,
            metadata: {
              field: 'account_alerts',
              alertSeverity,
              alertType,
              ...(alertStatus ? { alertStatus } : {}),
              signatureVerified,
            },
          }).catch(() => {});

          eventsToStore.push({
            id: uuidv4(),
            field: 'account_alerts',
            kind: 'account_alert',
            severity,
            ...(wabaId ? { wabaId } : {}),
            eventName: `${alertSeverity} · ${alertType}`,
            preview,
            ...(details ? { details } : {}),
            signatureVerified,
            eventTimestamp: entryTimestamp,
            receivedAt: nowIso,
          });
          processedAccountEvents += 1;
          break;
        }

        case 'account_review_update': {
          const decision = sanitizeText(value.decision, 48) || 'UPDATED';
          const reason = sanitizeText(value.rejection_reason, 220);
          const upper = decision.toUpperCase();
          const severity: WhatsAppWebhookEventRecord['severity'] =
            upper === 'REJECTED'
              ? 'critical'
              : upper === 'DEFERRED' || upper === 'PENDING'
              ? 'warning'
              : upper === 'APPROVED'
              ? 'success'
              : 'info';

          const preview = `Examen du compte Meta : ${decision}`;

          await appendAuditLog({
            action: 'whatsapp.account_event',
            reservationNumber: 'WHATSAPP-SYSTEM',
            actorEmail: 'meta-whatsapp-webhook',
            actorRole: 'system',
            details: reason ? `${preview} — ${reason}` : preview,
            metadata: {
              field: 'account_review_update',
              decision,
              signatureVerified,
            },
          }).catch(() => {});

          eventsToStore.push({
            id: uuidv4(),
            field: 'account_review_update',
            kind: 'account_review',
            severity,
            ...(wabaId ? { wabaId } : {}),
            eventName: decision,
            preview,
            ...(reason ? { details: reason } : {}),
            signatureVerified,
            eventTimestamp: entryTimestamp,
            receivedAt: nowIso,
          });
          processedAccountEvents += 1;
          break;
        }

        case 'security': {
          const eventName = sanitizeText(value.event, 64) || 'SECURITY_EVENT';
          const requester = sanitizeText(value.requester, 120);
          const upper = eventName.toUpperCase();
          const severity: WhatsAppWebhookEventRecord['severity'] =
            upper.includes('DISABLED') || upper.includes('RESET')
              ? 'warning'
              : 'info';

          const preview = `Sécurité WhatsApp${
            displayPhoneNumber ? ` (${displayPhoneNumber})` : ''
          } : ${eventName}`;
          const details = requester ? `Demandeur : ${requester}` : undefined;

          await appendAuditLog({
            action: 'whatsapp.security_event',
            reservationNumber: 'WHATSAPP-SYSTEM',
            actorEmail: requester || 'meta-whatsapp-webhook',
            actorRole: 'system',
            details: details ? `${preview} — ${details}` : preview,
            metadata: {
              field: 'security',
              eventName,
              ...(displayPhoneNumber ? { displayPhoneNumber } : {}),
              signatureVerified,
            },
          }).catch(() => {});

          eventsToStore.push({
            id: uuidv4(),
            field: 'security',
            kind: 'security',
            severity,
            ...(wabaId ? { wabaId } : {}),
            ...(displayPhoneNumber ? { displayPhoneNumber } : {}),
            eventName,
            preview,
            ...(details ? { details } : {}),
            signatureVerified,
            eventTimestamp: entryTimestamp,
            receivedAt: nowIso,
          });
          processedSecurityEvents += 1;
          break;
        }

        default:
          break;
      }
    }
  }

  await appendWhatsAppWebhookEvents(eventsToStore);

  const totalProcessed =
    processedStatuses +
    processedMessages +
    processedCalls +
    processedTemplateEvents +
    processedPhoneEvents +
    processedAccountEvents +
    processedSecurityEvents;

  return {
    ok: true,
    processedStatuses,
    processedMessages,
    processedCalls,
    processedTemplateEvents,
    processedPhoneEvents,
    processedAccountEvents,
    processedSecurityEvents,
    totalProcessed,
  };
}
