import type { Lancamento, LaunchFloorPlan } from '../../core';

export const VISIT_TIME_ZONE = 'America/Sao_Paulo';
export const DEFAULT_VISIT_DATE_COUNT = 7;

export type VisitFormatKey = 'presencial' | 'videochamada';
export type VisitWindowKey = 'manha' | 'tarde' | 'fim_de_tarde';

export interface VisitFormatOption {
  readonly key: VisitFormatKey;
  readonly label: string;
  readonly messagePhrase: string;
  readonly icsSummaryPrefix: string;
}

export interface VisitWindowOption {
  readonly key: VisitWindowKey;
  readonly label: string;
  readonly messagePhrase: string;
  readonly startHour: number;
  readonly endHour: number;
}

export interface VisitDateOption {
  /** ISO calendar date in America/Sao_Paulo (YYYY-MM-DD). */
  readonly isoDate: string;
  /** Compact Portuguese label shown on chips and in WhatsApp messages (e.g. "Amanhã, Sex 11" or "Sáb 12"). */
  readonly label: string;
  /** Accessible full description for screen readers. */
  readonly ariaLabel: string;
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

export interface VisitScheduleSelection {
  readonly format: VisitFormatOption;
  readonly date: VisitDateOption;
  readonly window: VisitWindowOption;
}

export interface VisitCalendarEventInput {
  readonly launchName: string;
  readonly slug?: string;
  readonly neighborhood?: string;
  readonly address?: string;
  readonly plan?: Pick<LaunchFloorPlan, 'titulo' | 'metragem'> | null;
  readonly schedule: VisitScheduleSelection;
  readonly createdAt?: Date;
}

export const VISIT_FORMAT_OPTIONS: readonly [VisitFormatOption, ...VisitFormatOption[]] = [
  {
    key: 'presencial',
    label: 'Presencial no decorado',
    messagePhrase: 'presencial no decorado',
    icsSummaryPrefix: 'Visita presencial no decorado',
  },
  {
    key: 'videochamada',
    label: 'Videochamada',
    messagePhrase: 'por videochamada',
    icsSummaryPrefix: 'Visita por videochamada',
  },
];

export const VISIT_WINDOW_OPTIONS: readonly [VisitWindowOption, ...VisitWindowOption[]] = [
  {
    key: 'manha',
    label: 'Manhã (09h–12h)',
    messagePhrase: 'da manhã (09h–12h)',
    startHour: 9,
    endHour: 12,
  },
  {
    key: 'tarde',
    label: 'Tarde (14h–17h)',
    messagePhrase: 'da tarde (14h–17h)',
    startHour: 14,
    endHour: 17,
  },
  {
    key: 'fim_de_tarde',
    label: 'Fim de tarde (17h–19h)',
    messagePhrase: 'do fim de tarde (17h–19h)',
    startHour: 17,
    endHour: 19,
  },
];

const PT_SHORT_WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;
const PT_LONG_WEEKDAYS = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
] as const;
const PT_LONG_MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const;

const SAO_PAULO_DATE_PARTS_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: VISIT_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function getSaoPauloCalendarDate(referenceDate: Date = new Date()): {
  year: number;
  month: number;
  day: number;
} {
  const parts = SAO_PAULO_DATE_PARTS_FORMATTER.formatToParts(referenceDate);
  const year = Number(
    parts.find((part) => part.type === 'year')?.value ?? referenceDate.getUTCFullYear(),
  );
  const month = Number(
    parts.find((part) => part.type === 'month')?.value ?? referenceDate.getUTCMonth() + 1,
  );
  const day = Number(
    parts.find((part) => part.type === 'day')?.value ?? referenceDate.getUTCDate(),
  );
  return { year, month, day };
}

/**
 * Generates the next `count` calendar days starting from tomorrow in `America/Sao_Paulo`.
 * Uses UTC noon calendar arithmetic with static Portuguese weekday names so SSR and
 * browser output stay deterministic across ICU versions.
 */
export function generateUpcomingVisitDates(
  referenceDate: Date = new Date(),
  count = DEFAULT_VISIT_DATE_COUNT,
): readonly VisitDateOption[] {
  const base = getSaoPauloCalendarDate(referenceDate);
  const safeCount = Math.max(1, Math.floor(count));
  const options: VisitDateOption[] = [];

  for (let offset = 1; offset <= safeCount; offset += 1) {
    const candidate = new Date(Date.UTC(base.year, base.month - 1, base.day + offset, 12, 0, 0));
    const year = candidate.getUTCFullYear();
    const month = candidate.getUTCMonth() + 1;
    const day = candidate.getUTCDate();
    const weekdayIndex = candidate.getUTCDay();
    const shortWeekday = PT_SHORT_WEEKDAYS[weekdayIndex] ?? 'Seg';
    const longWeekday = PT_LONG_WEEKDAYS[weekdayIndex] ?? 'segunda-feira';
    const longMonth = PT_LONG_MONTHS[month - 1] ?? '';

    const isoDate = `${year}-${pad2(month)}-${pad2(day)}`;
    const dayLabel = `${shortWeekday} ${day}`;
    const label = offset === 1 ? `Amanhã, ${dayLabel}` : dayLabel;
    const ariaLabel =
      offset === 1
        ? `Amanhã, ${longWeekday}, ${day} de ${longMonth}`
        : `${longWeekday}, ${day} de ${longMonth}`;

    options.push({
      isoDate,
      label,
      ariaLabel,
      year,
      month,
      day,
    });
  }

  return options;
}

export function createDefaultVisitSchedule(
  referenceDate: Date = new Date(),
): VisitScheduleSelection {
  const dates = generateUpcomingVisitDates(referenceDate, DEFAULT_VISIT_DATE_COUNT);
  return {
    format: VISIT_FORMAT_OPTIONS[0],
    date: dates[0]!,
    window: VISIT_WINDOW_OPTIONS[0],
  };
}

function formatPlanDescriptor(
  plan: Pick<LaunchFloorPlan, 'titulo' | 'metragem' | 'unidades'>,
): string {
  const unitsText = plan.unidades ? `, ${plan.unidades}` : '';
  return `${plan.titulo} (${plan.metragem}${unitsText})`;
}

export function buildLaunchVisitMessage(
  item: Pick<Lancamento, 'nome' | 'bairro'>,
  schedule: VisitScheduleSelection,
  plan?: Pick<LaunchFloorPlan, 'titulo' | 'metragem' | 'unidades'> | null,
): string {
  if (plan) {
    return `Oi! Quero agendar uma visita para conhecer a planta ${formatPlanDescriptor(plan)} do ${item.nome} (${item.bairro}), ${schedule.format.messagePhrase}, para ${schedule.date.label}, no período ${schedule.window.messagePhrase}.`;
  }

  return `Oi! Quero agendar uma visita ${schedule.format.messagePhrase} do ${item.nome} (${item.bairro}) para ${schedule.date.label}, no período ${schedule.window.messagePhrase}.`;
}

export function buildConciergeVisitMessage(schedule: VisitScheduleSelection): string {
  return `Olá! Gostaria de agendar uma visita ${schedule.format.messagePhrase} em um lançamento do Terraço em BH para ${schedule.date.label}, no período ${schedule.window.messagePhrase}.`;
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
  let limit = 75;

  for (const char of line) {
    const charBytes = encoder.encode(char).length;
    if (currentBytes + charBytes > limit && current.length > 0) {
      segments.push(current);
      current = ` ${char}`;
      currentBytes = 1 + charBytes;
      limit = 75;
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

  const descriptionLines = [
    `Empreendimento: ${neighborhood ? `${launchName} (${neighborhood})` : launchName}`,
    ...(plan ? [`Planta: ${plan.titulo} (${plan.metragem})`] : []),
    `Formato: ${schedule.format.label}`,
    `Data: ${schedule.date.label} (${schedule.date.isoDate})`,
    `Período: ${schedule.window.label}`,
    ...(address?.trim() ? [`Endereço: ${address.trim()}`] : []),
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
    `DTSTART;TZID=${VISIT_TIME_ZONE}:${formatLocalIcsDateTime(schedule.date, schedule.window.startHour)}`,
    `DTEND;TZID=${VISIT_TIME_ZONE}:${formatLocalIcsDateTime(schedule.date, schedule.window.endHour)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    ...(address?.trim() ? [`LOCATION:${escapeIcsText(address.trim())}`] : []),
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
