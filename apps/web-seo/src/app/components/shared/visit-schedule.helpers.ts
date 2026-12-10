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

export interface VisitScheduleContext {
  readonly decoradoDisponivel?: boolean;
  readonly address?: string | null;
  readonly neighborhood?: string | null;
}

export const VISIT_CONFIRMATION_NOTICE =
  'Preferência de horário sujeita à confirmação do corretor pelo WhatsApp, e-mail ou telefone escolhido.';

export const ONLINE_VISIT_VENUE_HINT =
  'Atendimento online: o link da videochamada será enviado pelo WhatsApp ou por e-mail.';

export {
  ONLINE_VISIT_ICS_LOCATION,
  type VisitCalendarEventInput,
  buildVisitIcsContent,
  buildVisitIcsFilename,
  downloadVisitIcs,
} from './visit-schedule-ics.helpers';

export const NEUTRAL_IN_PERSON_FORMAT_OPTION: VisitFormatOption = {
  key: 'presencial',
  label: 'Atendimento presencial',
  messagePhrase: 'presencial',
  icsSummaryPrefix: 'Visita presencial',
};

export const MODEL_UNIT_IN_PERSON_FORMAT_OPTION: VisitFormatOption = {
  key: 'presencial',
  label: 'Presencial no decorado',
  messagePhrase: 'presencial no decorado',
  icsSummaryPrefix: 'Visita presencial no decorado',
};

export const VIDEO_CALL_FORMAT_OPTION: VisitFormatOption = {
  key: 'videochamada',
  label: 'Videochamada',
  messagePhrase: 'por videochamada',
  icsSummaryPrefix: 'Visita por videochamada',
};

export const VISIT_FORMAT_OPTIONS: readonly [VisitFormatOption, ...VisitFormatOption[]] = [
  NEUTRAL_IN_PERSON_FORMAT_OPTION,
  VIDEO_CALL_FORMAT_OPTION,
];

const MODEL_UNIT_VISIT_FORMAT_OPTIONS: readonly [VisitFormatOption, ...VisitFormatOption[]] = [
  MODEL_UNIT_IN_PERSON_FORMAT_OPTION,
  VIDEO_CALL_FORMAT_OPTION,
];

export function resolveVisitFormatOptions(
  context?: VisitScheduleContext | null,
): readonly [VisitFormatOption, ...VisitFormatOption[]] {
  return context?.decoradoDisponivel === true
    ? MODEL_UNIT_VISIT_FORMAT_OPTIONS
    : VISIT_FORMAT_OPTIONS;
}

export function createLaunchVisitContext(
  item?: Pick<Lancamento, 'endereco' | 'bairro' | 'visita'> | null,
): VisitScheduleContext {
  const customVenue = item?.visita?.localPresencial?.trim();
  const address = customVenue || item?.endereco?.trim() || null;
  const neighborhood = item?.bairro?.trim() || null;

  return {
    decoradoDisponivel: item?.visita?.decoradoDisponivel === true,
    address,
    neighborhood,
  };
}

export function resolveVisitVenueHint(
  formatKey: VisitFormatKey,
  context?: VisitScheduleContext | null,
): string {
  if (formatKey === 'videochamada') {
    return ONLINE_VISIT_VENUE_HINT;
  }

  const address = context?.address?.trim();
  const neighborhood = context?.neighborhood?.trim();
  const locationText = address
    ? neighborhood && !address.toLowerCase().includes(neighborhood.toLowerCase())
      ? `${address} — ${neighborhood}`
      : address
    : null;

  if (context?.decoradoDisponivel === true) {
    return locationText
      ? `Atendimento no decorado: ${locationText}.`
      : 'Atendimento presencial no decorado, com endereço confirmado pelo corretor pelo WhatsApp ou por e-mail.';
  }

  return locationText
    ? `Atendimento presencial agendado: ${locationText}.`
    : 'Atendimento presencial em Belo Horizonte, com local confirmado pelo corretor pelo WhatsApp ou por e-mail.';
}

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
  context?: VisitScheduleContext | null,
): VisitScheduleSelection {
  const dates = generateUpcomingVisitDates(referenceDate, DEFAULT_VISIT_DATE_COUNT);
  const formatOptions = resolveVisitFormatOptions(context);
  return {
    format: formatOptions[0],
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
