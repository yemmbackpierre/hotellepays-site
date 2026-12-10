import fs from 'fs/promises';
import path from 'path';
import nodemailer from 'nodemailer';
import { readAdminsFromFile } from '@/app/lib/adminAuth';
import { getSiteContent } from '@/app/lib/siteContent';
import {
  type EmailHotelContext,
  type EmailTemplatesConfig,
  SAMPLE_RESERVATION_FOR_PREVIEW,
  escapeHtml,
  mergeEmailTemplatesConfig,
  renderEmailFromTemplate,
} from '@/app/lib/emailTemplates';
import type { EmailReceiptSummary, StoredReservation } from '@/app/types/reservation';

const OUTBOX_FILE_PATH = path.join(process.cwd(), 'app', 'data', 'email-outbox.json');

interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

interface OutboxRecord {
  id: string;
  to: string;
  subject: string;
  replyTo?: string;
  reservationNumber: string;
  recipientRole: 'guest' | 'admin';
  html: string;
  text: string;
  attachments?: Array<{ filename: string; contentType: string; sizeBytes: number }>;
  sentAt: string;
  mode: 'outbox';
}

async function resolveHotelAndTemplates(
  overrideTemplates?: Partial<EmailTemplatesConfig> | null
): Promise<{
  hotel: EmailHotelContext;
  templates: EmailTemplatesConfig;
}> {
  const [siteContent, admins] = await Promise.all([
    getSiteContent(),
    readAdminsFromFile(),
  ]);

  const templates = overrideTemplates
    ? mergeEmailTemplatesConfig(siteContent.emailTemplates, overrideTemplates)
    : siteContent.emailTemplates;

  const envNotificationEmail = process.env.NOTIFICATIONEMAIL?.trim();
  const configuredAdmin = templates.adminRecipientEmail?.trim();
  const envAdmin = process.env.ADMIN_NOTIFICATION_EMAIL?.trim();
  const footerEmail = siteContent.footer?.contact?.email?.trim();
  const fileAdminEmail = admins[0]?.email?.trim();
  const resolvedManagerEmail =
    envNotificationEmail ||
    configuredAdmin ||
    envAdmin ||
    footerEmail ||
    fileAdminEmail ||
    'hotellepays@gmail.com';

  return {
    hotel: {
      adminEmail: resolvedManagerEmail,
      notificationEmail: resolvedManagerEmail,
      hotelPhone: siteContent.footer?.contact?.phone || '+221 77 698 63 82',
      hotelAddress: siteContent.footer?.contact?.address || 'Sendou, Dakar, Sénégal',
      hotelName: 'Hôtel Le Pays',
    },
    templates,
  };
}

let outboxWriteQueue: Promise<void> = Promise.resolve();

async function appendOutboxRecord(record: OutboxRecord): Promise<void> {
  const run = async () => {
    let existing: OutboxRecord[] = [];
    try {
      const raw = await fs.readFile(OUTBOX_FILE_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) existing = parsed as OutboxRecord[];
    } catch {
      existing = [];
    }
    existing.unshift(record);
    const trimmed = existing.slice(0, 100);
    await fs.mkdir(path.dirname(OUTBOX_FILE_PATH), { recursive: true });
    const tmpPath = `${OUTBOX_FILE_PATH}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(trimmed, null, 2), 'utf-8');
    await fs.rename(tmpPath, OUTBOX_FILE_PATH);
  };

  const next = outboxWriteQueue.then(run, run);
  outboxWriteQueue = next.catch(() => {});
  return next;
}

function resolveResendFromAddress(): string {
  const resendFrom = process.env.RESEND_FROM?.trim();
  if (resendFrom) return resendFrom;

  const smtpFrom = process.env.SMTP_FROM?.trim();
  if (smtpFrom && !/@(gmail|yahoo|hotmail|outlook|live)\./i.test(smtpFrom)) {
    return smtpFrom;
  }

  return 'Hôtel Le Pays <onboarding@resend.dev>';
}

async function dispatchSingleEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  reservationNumber: string;
  recipientRole: 'guest' | 'admin';
  attachments?: EmailAttachment[];
}): Promise<{ ok: boolean; mode: 'smtp' | 'resend' | 'outbox'; messageId?: string; error?: string }> {
  const recipient = (params.to || '').trim();
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(recipient)) {
    return {
      ok: false,
      mode: 'outbox',
      error: `Adresse e-mail destinataire invalide : ${params.to || '(vide)'}`,
    };
  }

  const cleanEnv = (val?: string) =>
    (val || '').trim().replace(/^["'](.*)["']$/, '$1').trim();

  const fromAddress =
    cleanEnv(process.env.SMTP_FROM) ||
    cleanEnv(process.env.SMTP_USER) ||
    'Hôtel Le Pays <noreply@hotellepays.com>';

  const smtpHost = cleanEnv(process.env.SMTP_HOST);
  const smtpUser = cleanEnv(process.env.SMTP_USER);
  const smtpPass = cleanEnv(process.env.SMTP_PASS);
  const resendKey = cleanEnv(process.env.RESEND_API_KEY);

  const trySmtp = async () => {
    try {
      const port = Number(process.env.SMTP_PORT || 587);
      const secure = process.env.SMTP_SECURE === 'true' || port === 465;
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port,
        secure,
        ...(smtpUser && smtpPass
          ? {
              auth: {
                user: smtpUser,
                pass: smtpPass,
              },
            }
          : {}),
      });

      const info = await transporter.sendMail({
        from: fromAddress,
        to: recipient,
        subject: params.subject,
        html: params.html,
        text: params.text,
        ...(params.replyTo ? { replyTo: params.replyTo } : {}),
        ...(params.attachments && params.attachments.length > 0
          ? {
              attachments: params.attachments.map((att) => ({
                filename: att.filename,
                content: att.content,
                contentType: att.contentType,
              })),
            }
          : {}),
      });

      return { ok: true as const, mode: 'smtp' as const, messageId: info.messageId };
    } catch (err) {
      return {
        ok: false as const,
        mode: 'smtp' as const,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  };

  const tryResend = async () => {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: resolveResendFromAddress(),
          to: [recipient],
          subject: params.subject,
          html: params.html,
          text: params.text,
          ...(params.replyTo ? { reply_to: params.replyTo } : {}),
          ...(params.attachments && params.attachments.length > 0
            ? {
                attachments: params.attachments.map((att) => ({
                  filename: att.filename,
                  content: att.content.toString('base64'),
                })),
              }
            : {}),
        }),
      });
      const rawText = await res.text();
      let json: { id?: string; message?: string } = {};
      try {
        json = JSON.parse(rawText) as { id?: string; message?: string };
      } catch {
        json = {};
      }
      if (!res.ok) {
        return {
          ok: false as const,
          mode: 'resend' as const,
          error: json?.message || rawText.slice(0, 200) || `HTTP ${res.status}`,
        };
      }
      return { ok: true as const, mode: 'resend' as const, messageId: json?.id };
    } catch (err) {
      return {
        ok: false as const,
        mode: 'resend' as const,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  };

  // 1. Prefer Nodemailer SMTP when complete SMTP credentials are configured
  if (smtpHost && smtpUser && smtpPass) {
    const smtpRes = await trySmtp();
    if (smtpRes.ok) return smtpRes;
    // Fallback to Resend if configured
    if (resendKey) {
      const resendFallback = await tryResend();
      if (resendFallback.ok) return resendFallback;
    }
    return smtpRes;
  }

  // 2. Resend API transport
  if (resendKey) {
    return tryResend();
  }

  // 3. Nodemailer SMTP relay without auth (e.g. local MailHog)
  if (smtpHost) {
    return trySmtp();
  }

  // 4. Local outbox fallback when no external mail provider env vars are configured
  const messageId = `outbox-${params.recipientRole}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  await appendOutboxRecord({
    id: messageId,
    to: recipient,
    subject: params.subject,
    replyTo: params.replyTo,
    reservationNumber: params.reservationNumber,
    recipientRole: params.recipientRole,
    html: params.html,
    text: params.text,
    ...(params.attachments && params.attachments.length > 0
      ? {
          attachments: params.attachments.map((att) => ({
            filename: att.filename,
            contentType: att.contentType,
            sizeBytes: att.content.length,
          })),
        }
      : {}),
    sentAt: new Date().toISOString(),
    mode: 'outbox',
  });
  return { ok: true, mode: 'outbox', messageId };
}

export async function sendReservationConfirmationEmails(
  reservation: StoredReservation
): Promise<EmailReceiptSummary> {
  const { hotel, templates } = await resolveHotelAndTemplates();
  const userEmail = (reservation.customer?.email || '').trim();
  const adminEmail = hotel.adminEmail;
  const sentAt = new Date().toISOString();
  const errors: string[] = [];

  const guestMsg = renderEmailFromTemplate('guest', reservation, templates, hotel);
  const adminMsg = renderEmailFromTemplate('admin', reservation, templates, hotel);

  const safeDispatch = async (
    fn: () => Promise<{ ok: boolean; mode: 'smtp' | 'resend' | 'outbox'; messageId?: string; error?: string }>
  ) => {
    try {
      return await fn();
    } catch (err) {
      return {
        ok: false,
        mode: 'outbox' as const,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  };

  const [userResult, adminResult] = await Promise.all([
    userEmail
      ? safeDispatch(() =>
          dispatchSingleEmail({
            to: userEmail,
            subject: guestMsg.subject,
            html: guestMsg.html,
            text: guestMsg.text,
            replyTo: adminEmail,
            reservationNumber: reservation.reservationNumber,
            recipientRole: 'guest',
          })
        )
      : Promise.resolve<{
          ok: boolean;
          mode: 'smtp' | 'resend' | 'outbox';
          messageId?: string;
          error?: string;
          skipped?: boolean;
        }>({
          ok: false,
          mode: 'outbox',
          skipped: true,
        }),
    safeDispatch(() =>
      dispatchSingleEmail({
        to: adminEmail,
        subject: adminMsg.subject,
        html: adminMsg.html,
        text: adminMsg.text,
        replyTo: userEmail || undefined,
        reservationNumber: reservation.reservationNumber,
        recipientRole: 'admin',
      })
    ),
  ]);

  if (userEmail && !userResult.ok && userResult.error) errors.push(`Client: ${userResult.error}`);
  if (!adminResult.ok && adminResult.error) errors.push(`Admin: ${adminResult.error}`);

  return {
    userSent: userResult.ok,
    adminSent: adminResult.ok,
    mode: (userEmail ? userResult.mode : adminResult.mode) || 'outbox',
    userEmail,
    adminEmail,
    sentAt,
    userMessageId: userResult.messageId,
    adminMessageId: adminResult.messageId,
    ...(errors.length > 0 ? { errors } : {}),
  };
}

export async function sendReservationPdfEmailToClient(params: {
  reservation: StoredReservation;
  pdfBuffer: Buffer;
  filename: string;
  verificationUrl: string;
}): Promise<{
  ok: boolean;
  mode: 'smtp' | 'resend' | 'outbox';
  recipientEmail: string;
  messageId?: string;
  error?: string;
}> {
  const { reservation, pdfBuffer, filename, verificationUrl } = params;
  const recipientEmail = (reservation.customer?.email || '').trim();
  if (!recipientEmail) {
    return {
      ok: false,
      mode: 'outbox',
      recipientEmail: '',
      error: 'Adresse e-mail du client manquante.',
    };
  }

  const { hotel, templates } = await resolveHotelAndTemplates();
  const accentColor = /^#[0-9a-fA-F]{3,8}$/.test(templates.accentColor)
    ? templates.accentColor
    : '#b4833e';
  const officialEmail = hotel.notificationEmail || hotel.adminEmail;
  const guestName = reservation.customer?.name || 'Client';
  const statusText =
    reservation.status === 'confirmed'
      ? 'Confirmée'
      : reservation.status === 'completed'
        ? 'Séjour terminé'
        : reservation.status === 'cancelled'
          ? 'Annulée'
          : 'En attente de validation';

  const subject =
    reservation.status === 'pending'
      ? `Dossier de réservation PDF (En attente) — ${reservation.reservationNumber} (${hotel.hotelName})`
      : reservation.status === 'cancelled'
        ? `Attestation de réservation PDF (Annulée) — ${reservation.reservationNumber} (${hotel.hotelName})`
        : `Fiche officielle de confirmation PDF — Réservation ${reservation.reservationNumber} (${hotel.hotelName})`;

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f1ea;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f1ea;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background-color:#ffffff;border:1px solid #e5dfd2;border-radius:10px;overflow:hidden;">
          <tr>
            <td style="background-color:#18181b;padding:24px 28px;border-bottom:3px solid ${escapeHtml(accentColor)};">
              <p style="margin:0 0 4px;font-size:11px;letter-spacing:1.8px;text-transform:uppercase;color:${escapeHtml(accentColor)};font-weight:700;">
                ${escapeHtml(hotel.hotelName)} · Document Officiel
              </p>
              <h1 style="margin:0;font-size:20px;line-height:1.3;color:#ffffff;font-weight:700;">
                Confirmation de réservation (PDF)
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px;font-size:14px;line-height:1.65;color:#334155;">
              <p style="margin:0 0 12px;">Bonjour <strong>${escapeHtml(guestName)}</strong>,</p>
              <p style="margin:0 0 14px;">
                Veuillez trouver en pièce jointe votre fiche officielle de confirmation de réservation au format PDF pour votre dossier de séjour à l'<strong>${escapeHtml(hotel.hotelName)}</strong>.
              </p>
              <div style="margin:0 0 16px;padding:14px;background-color:#faf8f4;border:1px solid #e5dfd2;border-radius:8px;font-size:13px;">
                <strong>Référence :</strong> ${escapeHtml(reservation.reservationNumber)}<br />
                <strong>Statut officiel :</strong> ${escapeHtml(statusText)}<br />
                <strong>Vérification en ligne :</strong> <a href="${escapeHtml(verificationUrl)}" style="color:${escapeHtml(accentColor)};">Vérifier l'authenticité</a>
              </div>
              <p style="margin:0;padding-top:14px;border-top:1px solid #e5e7eb;font-size:12px;color:#64748b;">
                <strong>${escapeHtml(hotel.hotelName)}</strong> · ${escapeHtml(hotel.hotelAddress)}<br />
                Téléphone : ${escapeHtml(hotel.hotelPhone)} · E-mail officiel : ${escapeHtml(officialEmail)}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `${hotel.hotelName} — Fiche officielle de confirmation de réservation`,
    '',
    `Bonjour ${guestName},`,
    `Veuillez trouver en pièce jointe votre confirmation PDF pour la réservation ${reservation.reservationNumber} (Statut : ${statusText}).`,
    `Vérification officielle en ligne : ${verificationUrl}`,
    '',
    `${hotel.hotelName} | ${hotel.hotelPhone} | ${officialEmail} | ${hotel.hotelAddress}`,
  ].join('\n');

  const result = await dispatchSingleEmail({
    to: recipientEmail,
    subject,
    html,
    text,
    replyTo: officialEmail,
    reservationNumber: reservation.reservationNumber,
    recipientRole: 'guest',
    attachments: [
      {
        filename,
        content: pdfBuffer,
        contentType: 'application/pdf',
      },
    ],
  });

  return {
    ok: result.ok,
    mode: result.mode,
    recipientEmail,
    messageId: result.messageId,
    ...(result.error ? { error: result.error } : {}),
  };
}

export async function sendTestConfirmationEmail(params: {
  templateType: 'guest' | 'admin';
  recipientEmail: string;
  templateConfig?: Partial<EmailTemplatesConfig> | null;
}): Promise<{
  ok: boolean;
  mode: 'smtp' | 'resend' | 'outbox';
  recipientEmail: string;
  subject: string;
  messageId?: string;
  error?: string;
}> {
  const { hotel, templates } = await resolveHotelAndTemplates(params.templateConfig);
  const sampleReservation: StoredReservation = {
    ...SAMPLE_RESERVATION_FOR_PREVIEW,
    customer: {
      ...SAMPLE_RESERVATION_FOR_PREVIEW.customer,
      email: params.recipientEmail,
    },
  };

  const rendered = renderEmailFromTemplate(
    params.templateType,
    sampleReservation,
    templates,
    hotel,
    { isTest: true }
  );

  const result = await dispatchSingleEmail({
    to: params.recipientEmail,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    replyTo: hotel.adminEmail,
    reservationNumber: sampleReservation.reservationNumber,
    recipientRole: params.templateType,
  });

  return {
    ok: result.ok,
    mode: result.mode,
    recipientEmail: params.recipientEmail,
    subject: rendered.subject,
    messageId: result.messageId,
    ...(result.error ? { error: result.error } : {}),
  };
}

export async function sendClientVerificationCodeEmail(params: {
  email: string;
  code: string;
  expiresInMinutes: number;
}): Promise<{
  ok: boolean;
  mode: 'smtp' | 'resend' | 'outbox';
  messageId?: string;
  error?: string;
}> {
  const { hotel, templates } = await resolveHotelAndTemplates();
  const accentColor = /^#[0-9a-fA-F]{3,8}$/.test(templates.accentColor)
    ? templates.accentColor
    : '#b4833e';
  const subject = `Votre code de vérification (${params.code}) — ${hotel.hotelName}`;

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f1ea;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f1ea;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellspacing="0" cellpadding="0" style="max-width:560px;width:100%;background-color:#ffffff;border:1px solid #e5dfd2;border-radius:10px;overflow:hidden;">
          <tr>
            <td style="background-color:#18181b;padding:24px 30px;border-bottom:3px solid ${escapeHtml(accentColor)};">
              <p style="margin:0 0 4px;font-size:11px;letter-spacing:1.8px;text-transform:uppercase;color:${escapeHtml(accentColor)};font-weight:700;">
                ${escapeHtml(hotel.hotelName)} · Espace Client
              </p>
              <h1 style="margin:0;font-size:20px;line-height:1.3;color:#ffffff;font-weight:700;">
                Code de vérification unique
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 30px;">
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#334155;">
                Vous avez demandé l'accès sécurisé à votre espace <strong>Mon Profil &amp; Mes Réservations</strong> avec l'adresse <strong>${escapeHtml(params.email)}</strong>.
              </p>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
                Saisissez le code à usage unique ci-dessous pour confirmer votre identité :
              </p>
              <div style="margin:0 0 20px;padding:18px;background-color:#faf8f4;border:1px dashed ${escapeHtml(accentColor)};border-radius:8px;text-align:center;">
                <span style="font-size:32px;letter-spacing:8px;font-weight:700;color:#0f172a;font-family:monospace;">
                  ${escapeHtml(params.code)}
                </span>
              </div>
              <p style="margin:0 0 10px;font-size:13px;color:#475569;line-height:1.6;">
                Ce code est valable pendant <strong>${params.expiresInMinutes} minutes</strong> et ne peut être utilisé qu'une seule fois.
              </p>
              <p style="margin:0;padding-top:16px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.6;color:#64748b;">
                Si vous n'êtes pas à l'origine de cette demande, ignorez simplement cet e-mail.<br />
                <strong>${escapeHtml(hotel.hotelName)}</strong> · ${escapeHtml(hotel.hotelAddress)}<br />
                Téléphone / WhatsApp : ${escapeHtml(hotel.hotelPhone)} · E-mail : ${escapeHtml(hotel.adminEmail)}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `${hotel.hotelName} — Code de vérification unique`,
    '',
    `Votre code de vérification pour accéder à votre espace client (${params.email}) est : ${params.code}`,
    '',
    `Ce code est valable pendant ${params.expiresInMinutes} minutes et à usage unique.`,
    "Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail.",
    '',
    `${hotel.hotelName} | ${hotel.hotelPhone} | ${hotel.adminEmail}`,
  ].join('\n');

  const result = await dispatchSingleEmail({
    to: params.email,
    subject,
    html,
    text,
    replyTo: hotel.adminEmail,
    reservationNumber: `OTP-${Date.now()}`,
    recipientRole: 'guest',
  });

  return {
    ok: result.ok,
    mode: result.mode,
    messageId: result.messageId,
    ...(result.error ? { error: result.error } : {}),
  };
}

