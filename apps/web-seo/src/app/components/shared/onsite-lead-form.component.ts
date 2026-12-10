import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  LEAD_CHANNEL_LABELS,
  LEAD_NOTE_MAX_LENGTH,
  LeadService,
  LiveAnnouncerService,
  type LeadFieldErrorKey,
  type LeadPreferredChannel,
  type LeadSubmissionResponse,
  type LeadVisitSchedulePayload,
  validateLeadPayload,
} from '../../core';
import { M3ButtonDirective, M3GroupDirective, M3GroupItemDirective } from './m3-tactile.directives';
import { TerracoIconComponent } from './terraco-icon.component';
import type { VisitScheduleSelection } from './visit-schedule.helpers';

interface PreferredChannelOption {
  readonly key: LeadPreferredChannel;
  readonly label: string;
}

const PREFERRED_CHANNEL_OPTIONS: readonly PreferredChannelOption[] = [
  { key: 'email', label: 'E-mail' },
  { key: 'telefone', label: 'Telefone' },
  { key: 'whatsapp', label: 'WhatsApp' },
];

let nextOnsiteFormInstanceId = 0;

@Component({
  selector: 'app-onsite-lead-form',
  imports: [M3ButtonDirective, M3GroupDirective, M3GroupItemDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block text-left',
  },
  templateUrl: './onsite-lead-form.component.html',
})
export class OnsiteLeadFormComponent {
  private readonly leadService = inject(LeadService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);
  private readonly instanceId = ++nextOnsiteFormInstanceId;

  readonly tone = input<'dark' | 'light'>('dark');
  readonly launchSlug = input.required<string>();
  readonly launchName = input.required<string>();
  readonly intent = input.required<string>();
  readonly source = input.required<string>();
  readonly floorPlanTitle = input<string | null>(null);
  readonly visitSchedule = input<VisitScheduleSelection | null>(null);
  readonly showIcsDownload = input<boolean>(false);

  readonly downloadIcs = output<void>();
  readonly submitted = output<LeadSubmissionResponse>();

  readonly channelOptions = PREFERRED_CHANNEL_OPTIONS;
  readonly noteMaxLength = LEAD_NOTE_MAX_LENGTH;

  readonly nameInputId = `onsite-lead-name-${this.instanceId}`;
  readonly nameErrorId = `onsite-lead-name-error-${this.instanceId}`;
  readonly channelLabelId = `onsite-lead-channel-${this.instanceId}`;
  readonly contactInputId = `onsite-lead-contact-${this.instanceId}`;
  readonly contactErrorId = `onsite-lead-contact-error-${this.instanceId}`;
  readonly noteInputId = `onsite-lead-note-${this.instanceId}`;
  readonly noteErrorId = `onsite-lead-note-error-${this.instanceId}`;

  readonly name = signal('');
  readonly preferredChannel = signal<LeadPreferredChannel>('email');
  readonly contactValue = signal('');
  readonly note = signal('');
  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly fieldErrors = signal<Partial<Record<LeadFieldErrorKey, string>>>({});
  readonly submittedResult = signal<LeadSubmissionResponse | null>(null);
  readonly submittedContactValue = signal('');

  protected readonly contactLabel = computed(() => {
    const channel = this.preferredChannel();
    if (channel === 'email') return 'E-mail';
    if (channel === 'telefone') return 'Telefone com DDD';
    return 'WhatsApp com DDD';
  });

  protected readonly contactInputType = computed(() =>
    this.preferredChannel() === 'email' ? 'email' : 'tel',
  );

  protected readonly contactAutocomplete = computed(() =>
    this.preferredChannel() === 'email' ? 'email' : 'tel',
  );

  protected readonly contactPlaceholder = computed(() =>
    this.preferredChannel() === 'email' ? 'voce@exemplo.com.br' : '(31) 99999-9999',
  );

  protected readonly submitButtonLabel = computed(() =>
    this.visitSchedule() ? 'Solicitar agendamento no site' : 'Enviar solicitação no site',
  );

  protected readonly labelClass = computed(() =>
    this.tone() === 'dark'
      ? 'block type-ui-micro font-medium tracking-wide text-ink-inverse/80'
      : 'block type-ui-micro font-medium tracking-wide text-ink',
  );

  protected readonly optionalTagClass = computed(() =>
    this.tone() === 'dark' ? 'font-normal text-ink-inverse/60' : 'font-normal text-ink-muted',
  );

  protected readonly fieldErrorClass = computed(() =>
    this.tone() === 'dark' ? 'type-ui-micro text-solar' : 'type-ui-micro text-action',
  );

  protected readonly alertErrorClass = computed(() =>
    this.tone() === 'dark'
      ? 'border-l-2 border-solar pl-3 type-ui-meta text-solar'
      : 'border-l-2 border-action pl-3 type-ui-meta text-action',
  );

  protected readonly privacyHintClass = computed(() =>
    this.tone() === 'dark' ? 'type-ui-micro text-ink-inverse/70' : 'type-ui-micro text-ink-muted',
  );

  protected readonly privacyLinkClass = computed(() =>
    this.tone() === 'dark'
      ? 'underline underline-offset-2 text-ink-inverse hover:text-ink-inverse/80'
      : 'underline underline-offset-2 text-ink hover:text-action',
  );

  protected readonly confirmationWrapperClass = computed(() =>
    this.tone() === 'dark'
      ? 'border-l-2 border-highlight pl-4 py-1'
      : 'border-l-2 border-brand pl-4 py-1',
  );

  protected readonly confirmationBadgeClass = computed(() =>
    this.tone() === 'dark'
      ? 'mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-ink-inverse'
      : 'mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand',
  );

  protected readonly confirmationTitleClass = computed(() =>
    this.tone() === 'dark' ? 'type-heading-sm text-ink-inverse' : 'type-heading-sm text-ink',
  );

  protected readonly confirmationBodyClass = computed(() =>
    this.tone() === 'dark' ? 'type-body-md text-ink-inverse/90' : 'type-body-md text-ink',
  );

  protected readonly confirmationMetaClass = computed(() =>
    this.tone() === 'dark' ? 'type-ui-meta text-ink-inverse/75' : 'type-ui-meta text-ink-muted',
  );

  protected inputClass(hasError: boolean): string {
    const base =
      'w-full min-h-[44px] rounded-sm border px-3.5 py-2 type-ui-label font-normal transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2';
    if (this.tone() === 'dark') {
      const border = hasError
        ? 'border-solar focus-visible:outline-solar'
        : 'border-ink-inverse/25 focus-visible:border-ink-inverse/60 focus-visible:outline-ink-inverse';
      return `${base} bg-white/[0.08] text-ink-inverse placeholder:text-ink-inverse/50 ${border}`;
    }
    const border = hasError
      ? 'border-action focus-visible:outline-action'
      : 'border-border-control focus-visible:border-ink focus-visible:outline-ink';
    return `${base} bg-canvas text-ink placeholder:text-ink-muted/70 ${border}`;
  }

  protected textareaClass(hasError: boolean): string {
    const base =
      'w-full min-h-[72px] rounded-sm border px-3.5 py-2.5 type-ui-label font-normal transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2';
    if (this.tone() === 'dark') {
      const border = hasError
        ? 'border-solar focus-visible:outline-solar'
        : 'border-ink-inverse/25 focus-visible:border-ink-inverse/60 focus-visible:outline-ink-inverse';
      return `${base} bg-white/[0.08] text-ink-inverse placeholder:text-ink-inverse/50 ${border}`;
    }
    const border = hasError
      ? 'border-action focus-visible:outline-action'
      : 'border-border-control focus-visible:border-ink focus-visible:outline-ink';
    return `${base} bg-canvas text-ink placeholder:text-ink-muted/70 ${border}`;
  }

  protected channelLabel(channel: LeadPreferredChannel): string {
    return LEAD_CHANNEL_LABELS[channel];
  }

  selectPreferredChannel(channel: LeadPreferredChannel): void {
    if (this.preferredChannel() === channel) {
      return;
    }
    this.preferredChannel.set(channel);
    this.clearFieldError('contactValue');
    this.submitError.set(null);
  }

  onNameInput(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
    this.clearFieldError('name');
    this.submitError.set(null);
  }

  onContactInput(event: Event): void {
    this.contactValue.set((event.target as HTMLInputElement).value);
    this.clearFieldError('contactValue');
    this.submitError.set(null);
  }

  onNoteInput(event: Event): void {
    this.note.set((event.target as HTMLTextAreaElement).value);
    this.clearFieldError('note');
    this.submitError.set(null);
  }

  resetForm(): void {
    this.submittedResult.set(null);
    this.submitError.set(null);
    this.fieldErrors.set({});
    this.note.set('');
  }

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.submitting()) {
      return;
    }

    const schedule = this.visitSchedule();
    const visitSchedulePayload: LeadVisitSchedulePayload | undefined = schedule
      ? {
          format: schedule.format.key,
          formatLabel: schedule.format.label,
          dateIso: schedule.date.isoDate,
          dateLabel: schedule.date.label,
          window: schedule.window.key,
          windowLabel: schedule.window.label,
        }
      : undefined;

    const candidatePayload = {
      name: this.name(),
      preferredChannel: this.preferredChannel(),
      contactValue: this.contactValue(),
      note: this.note().trim() || undefined,
      launchSlug: this.launchSlug(),
      launchName: this.launchName(),
      floorPlanTitle: this.floorPlanTitle()?.trim() || undefined,
      intent: this.intent(),
      source: this.source(),
      visitSchedule: visitSchedulePayload,
    };

    const validation = validateLeadPayload(candidatePayload);
    if (!validation.valid) {
      this.fieldErrors.set(validation.fieldErrors);
      this.submitError.set(validation.message);
      this.liveAnnouncer.announce(validation.message);
      return;
    }

    this.fieldErrors.set({});
    this.submitError.set(null);
    this.submitting.set(true);

    try {
      const response = await this.leadService.submitLead(candidatePayload);
      if (response.ok) {
        this.submittedContactValue.set(validation.data.contactValue);
        this.submittedResult.set(response);
        this.submitted.emit(response);
        this.liveAnnouncer.announce(
          `Solicitação recebida para ${this.launchName()}. Retorno por ${this.channelLabel(response.preferredChannel)}.`,
        );
        return;
      }

      if (response.fieldErrors) {
        this.fieldErrors.set(response.fieldErrors);
      }
      this.submitError.set(response.message);
      this.liveAnnouncer.announce(response.message);
    } finally {
      this.submitting.set(false);
    }
  }

  private clearFieldError(key: LeadFieldErrorKey): void {
    const current = this.fieldErrors();
    if (!current[key]) {
      return;
    }
    const next = { ...current };
    delete next[key];
    this.fieldErrors.set(next);
  }
}
