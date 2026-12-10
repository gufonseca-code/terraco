import type { LaunchFloorPlan } from '../../core';
import type { VisitDateOption, VisitScheduleSelection } from './visit-schedule.helpers';

export const VISIT_ICS_TIME_ZONE = 'America/Sao_Paulo';
export const ONLINE_VISIT_ICS_LOCATION = 'Videochamada online (link enviado pelo WhatsApp)';

export interface VisitCalendarEventInput {
  readonly launchName: string;
  readonly slug?: string;
  readonly neighborhood?: string;
  readonly address?: string;
  readonly plan?: Pick<LaunchFloorPlan, 'titulo' | 'metragem'> | null;
  readonly schedule: VisitScheduleSelection;
  readonly createdAt?: Date;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) {
    return line;
  }

  const segments: string[] = [];
  let current = '';
  let currentBytes = 0;
  const limit = 75;

  for (const char of line) {
    const charBytes = encoder.encode(char).length;
    if (currentBytes + charBytes > limit && current.length > 0) {
      segments.push(current);
      current = ` ${char}`;
      currentBytes = 1 + charBytes;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }

  if (current.length > 0) {
    segments.push(current);
  }

  return segments.join('\r\n');
}

function formatUtcTimestamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

function formatLocalIcsDateTime(date: VisitDateOption, hour: number): string {
  return `${date.year}${pad2(date.month)}${pad2(date.day)}T${pad2(hour)}0000`;
}

function sanitizeFilenameSlug(raw: string): string {
  return (
    raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'terraco'
  );
}

export function buildVisitIcsFilename(slugOrName: string, isoDate: string): string {
  return `visita-${sanitizeFilenameSlug(slugOrName)}-${isoDate}.ics`;
}

export function buildVisitIcsContent(event: VisitCalendarEventInput): string {
  const { launchName, slug, neighborhood, address, plan, schedule } = event;
  const createdAt = event.createdAt ?? new Date();
  const uidSlug = sanitizeFilenameSlug(slug || launchName);
  const uid = `visita-${uidSlug}-${schedule.date.isoDate}-${schedule.window.key}-${schedule.format.key}@meuterraco.com.br`;

  const planSuffix = plan ? ` (${plan.titulo})` : '';
  const summary = `${schedule.format.icsSummaryPrefix} — ${launchName}${planSuffix}`;
  const isVideoCall = schedule.format.key === 'videochamada';
  const trimmedAddress = address?.trim() ?? '';
  const icsLocation = isVideoCall ? ONLINE_VISIT_ICS_LOCATION : trimmedAddress;

  const descriptionLines = [
    `Empreendimento: ${neighborhood ? `${launchName} (${neighborhood})` : launchName}`,
    ...(plan ? [`Planta: ${plan.titulo} (${plan.metragem})`] : []),
    `Formato: ${schedule.format.label}`,
    `Data: ${schedule.date.label} (${schedule.date.isoDate})`,
    `Período: ${schedule.window.label}`,
    ...(isVideoCall
      ? [`Local: ${ONLINE_VISIT_ICS_LOCATION}`]
      : trimmedAddress
        ? [`Endereço: ${trimmedAddress}`]
        : []),
    'Lembrete local gerado pelo Terraço. Confirme o horário pelo WhatsApp com o corretor.',
  ];

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Terraco//Agendamento de Visita//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${formatUtcTimestamp(createdAt)}`,
    `DTSTART;TZID=${VISIT_ICS_TIME_ZONE}:${formatLocalIcsDateTime(schedule.date, schedule.window.startHour)}`,
    `DTEND;TZID=${VISIT_ICS_TIME_ZONE}:${formatLocalIcsDateTime(schedule.date, schedule.window.endHour)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    ...(icsLocation ? [`LOCATION:${escapeIcsText(icsLocation)}`] : []),
    `DESCRIPTION:${escapeIcsText(descriptionLines.join('\n'))}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

export function downloadVisitIcs(event: VisitCalendarEventInput, doc?: Document | null): boolean {
  if (
    !doc ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }

  const content = buildVisitIcsContent(event);
  const filename = buildVisitIcsFilename(
    event.slug || event.launchName,
    event.schedule.date.isoDate,
  );
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);

  try {
    const anchor = doc.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    doc.body?.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return true;
  } finally {
    if (typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
