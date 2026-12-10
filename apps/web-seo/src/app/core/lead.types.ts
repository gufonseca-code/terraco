import type { VisitFormatKey, VisitWindowKey } from '../components/shared/visit-schedule.helpers';

export type ContactChannelMode = 'whatsapp' | 'onsite';
export type LeadPreferredChannel = 'email' | 'telefone' | 'whatsapp';

export const LEAD_CHANNEL_LABELS: Readonly<Record<LeadPreferredChannel, string>> = {
  email: 'E-mail',
  telefone: 'Telefone',
  whatsapp: 'WhatsApp',
};

export interface LeadVisitSchedulePayload {
  readonly format: VisitFormatKey;
  readonly formatLabel: string;
  readonly dateIso: string;
  readonly dateLabel: string;
  readonly window: VisitWindowKey;
  readonly windowLabel: string;
}

export interface LeadSubmissionPayload {
  readonly name: string;
  readonly preferredChannel: LeadPreferredChannel;
  readonly contactValue: string;
  readonly note?: string;
  readonly launchSlug: string;
  readonly launchName: string;
  readonly floorPlanTitle?: string;
  readonly intent: string;
  readonly source: string;
  readonly visitSchedule?: LeadVisitSchedulePayload;
  readonly recaptchaToken: string;
  readonly utm?: Readonly<Record<string, string>>;
}

export interface LeadSubmissionResponse {
  readonly ok: true;
  readonly leadId: string;
  readonly preferredChannel: LeadPreferredChannel;
  readonly createdAtIso: string;
  readonly notificationQueued: boolean;
}

export type LeadErrorCode =
  'INVALID_PAYLOAD' | 'BOT_VERIFICATION_FAILED' | 'RATE_LIMITED' | 'INTERNAL_ERROR';

export type LeadFieldErrorKey = 'name' | 'preferredChannel' | 'contactValue' | 'note';

export interface LeadErrorResponse {
  readonly ok: false;
  readonly code: LeadErrorCode;
  readonly message: string;
  readonly fieldErrors?: Partial<Record<LeadFieldErrorKey, string>>;
}

export type LeadApiResponse = LeadSubmissionResponse | LeadErrorResponse;

export interface ValidatedLeadInput {
  readonly name: string;
  readonly preferredChannel: LeadPreferredChannel;
  readonly contactValue: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly note: string | null;
  readonly launchSlug: string;
  readonly launchName: string;
  readonly floorPlanTitle: string | null;
  readonly intent: string;
  readonly source: string;
  readonly visitSchedule: LeadVisitSchedulePayload | null;
  readonly utm: Record<string, string> | null;
}

export type LeadValidationResult =
  | { readonly valid: true; readonly data: ValidatedLeadInput }
  | {
      readonly valid: false;
      readonly message: string;
      readonly fieldErrors: Partial<Record<LeadFieldErrorKey, string>>;
    };

const VALID_PREFERRED_CHANNELS = new Set<LeadPreferredChannel>(['email', 'telefone', 'whatsapp']);
const VALID_VISIT_FORMATS = new Set<VisitFormatKey>(['presencial', 'videochamada']);
const VALID_VISIT_WINDOWS = new Set<VisitWindowKey>(['manha', 'tarde', 'fim_de_tarde']);
const SAFE_SLUG_PATTERN = /^[a-z0-9-]+$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const LEAD_NAME_MIN_LENGTH = 2;
export const LEAD_NAME_MAX_LENGTH = 120;
export const LEAD_CONTACT_MAX_LENGTH = 160;
export const LEAD_PHONE_MIN_LENGTH = 10;
export const LEAD_PHONE_MAX_LENGTH = 25;
export const LEAD_NOTE_MAX_LENGTH = 500;
export const LEAD_SLUG_MAX_LENGTH = 100;
export const LEAD_LAUNCH_NAME_MAX_LENGTH = 160;
export const LEAD_INTENT_MAX_LENGTH = 60;
export const LEAD_SOURCE_MAX_LENGTH = 80;

export function isValidLeadEmail(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length <= LEAD_CONTACT_MAX_LENGTH && EMAIL_PATTERN.test(trimmed);
}

export function normalizeBrazilianPhoneDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function isValidLeadPhone(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < LEAD_PHONE_MIN_LENGTH || trimmed.length > LEAD_PHONE_MAX_LENGTH) {
    return false;
  }
  const digits = normalizeBrazilianPhoneDigits(trimmed);
  return digits.length >= 10 && digits.length <= 13;
}

function readTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function validateVisitSchedule(raw: unknown): LeadVisitSchedulePayload | null | 'invalid' {
  if (raw === undefined || raw === null) {
    return null;
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return 'invalid';
  }

  const record = raw as Record<string, unknown>;
  const format = readTrimmedString(record['format']) as VisitFormatKey;
  const formatLabel = readTrimmedString(record['formatLabel']);
  const dateIso = readTrimmedString(record['dateIso']);
  const dateLabel = readTrimmedString(record['dateLabel']);
  const window = readTrimmedString(record['window']) as VisitWindowKey;
  const windowLabel = readTrimmedString(record['windowLabel']);

  if (
    !VALID_VISIT_FORMATS.has(format) ||
    !VALID_VISIT_WINDOWS.has(window) ||
    !ISO_DATE_PATTERN.test(dateIso) ||
    formatLabel.length < 1 ||
    formatLabel.length > 80 ||
    dateLabel.length < 1 ||
    dateLabel.length > 60 ||
    windowLabel.length < 1 ||
    windowLabel.length > 60
  ) {
    return 'invalid';
  }

  return {
    format,
    formatLabel,
    dateIso,
    dateLabel,
    window,
    windowLabel,
  };
}

function sanitizeUtm(raw: unknown): Record<string, string> | null {
  if (raw === undefined || raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const allowedKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
  const sanitized: Record<string, string> = {};
  const record = raw as Record<string, unknown>;

  for (const key of allowedKeys) {
    const val = readTrimmedString(record[key]);
    if (val.length > 0 && val.length <= 120) {
      sanitized[key] = val;
    }
  }

  return Object.keys(sanitized).length > 0 ? sanitized : null;
}

/**
 * Validates and normalizes an incoming lead submission payload.
 * Used identically on the client for instant validation and on the server in `POST /api/leads`.
 */
export function validateLeadPayload(raw: unknown): LeadValidationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      message: 'Envie os dados da solicitação em formato válido.',
      fieldErrors: {},
    };
  }

  const body = raw as Record<string, unknown>;
  const fieldErrors: Partial<Record<LeadFieldErrorKey, string>> = {};

  const name = readTrimmedString(body['name']);
  if (name.length < LEAD_NAME_MIN_LENGTH) {
    fieldErrors.name = 'Informe seu nome completo (mínimo de 2 caracteres).';
  } else if (name.length > LEAD_NAME_MAX_LENGTH) {
    fieldErrors.name = `O nome deve ter no máximo ${LEAD_NAME_MAX_LENGTH} caracteres.`;
  }

  const rawChannel = readTrimmedString(body['preferredChannel']) as LeadPreferredChannel;
  const preferredChannel = VALID_PREFERRED_CHANNELS.has(rawChannel) ? rawChannel : null;
  if (!preferredChannel) {
    fieldErrors.preferredChannel = 'Escolha como prefere receber o retorno.';
  }

  const contactValue = readTrimmedString(body['contactValue']);
  if (!contactValue) {
    fieldErrors.contactValue =
      preferredChannel === 'email'
        ? 'Informe um endereço de e-mail válido.'
        : 'Informe seu telefone ou WhatsApp com DDD.';
  } else if (preferredChannel === 'email') {
    if (!isValidLeadEmail(contactValue)) {
      fieldErrors.contactValue = 'Informe um endereço de e-mail válido.';
    }
  } else if (preferredChannel === 'telefone' || preferredChannel === 'whatsapp') {
    if (!isValidLeadPhone(contactValue)) {
      fieldErrors.contactValue = 'Informe um telefone com DDD (10 ou 11 dígitos).';
    }
  }

  const note = readTrimmedString(body['note']);
  if (note.length > LEAD_NOTE_MAX_LENGTH) {
    fieldErrors.note = `A observação deve ter no máximo ${LEAD_NOTE_MAX_LENGTH} caracteres.`;
  }

  const launchSlug = readTrimmedString(body['launchSlug']).toLowerCase();
  const launchName = readTrimmedString(body['launchName']);
  const floorPlanTitle = readTrimmedString(body['floorPlanTitle']);
  const intent = readTrimmedString(body['intent']);
  const source = readTrimmedString(body['source']);
  const visitSchedule = validateVisitSchedule(body['visitSchedule']);

  const metadataValid =
    launchSlug.length >= 1 &&
    launchSlug.length <= LEAD_SLUG_MAX_LENGTH &&
    SAFE_SLUG_PATTERN.test(launchSlug) &&
    launchName.length >= 1 &&
    launchName.length <= LEAD_LAUNCH_NAME_MAX_LENGTH &&
    floorPlanTitle.length <= LEAD_LAUNCH_NAME_MAX_LENGTH &&
    intent.length >= 1 &&
    intent.length <= LEAD_INTENT_MAX_LENGTH &&
    source.length >= 1 &&
    source.length <= LEAD_SOURCE_MAX_LENGTH &&
    visitSchedule !== 'invalid';

  if (Object.keys(fieldErrors).length > 0 || !preferredChannel || !metadataValid) {
    return {
      valid: false,
      message:
        Object.keys(fieldErrors).length > 0
          ? 'Revise os campos destacados antes de enviar.'
          : 'Os dados do empreendimento ou do agendamento são inválidos.',
      fieldErrors,
    };
  }

  return {
    valid: true,
    data: {
      name,
      preferredChannel,
      contactValue,
      email: preferredChannel === 'email' ? contactValue.toLowerCase() : null,
      phone: preferredChannel === 'email' ? null : contactValue,
      note: note.length > 0 ? note : null,
      launchSlug,
      launchName,
      floorPlanTitle: floorPlanTitle.length > 0 ? floorPlanTitle : null,
      intent,
      source,
      visitSchedule,
      utm: sanitizeUtm(body['utm']),
    },
  };
}
