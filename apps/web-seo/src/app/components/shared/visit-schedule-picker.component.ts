import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { M3ChipDirective, M3GroupDirective, M3GroupItemDirective } from './m3-tactile.directives';
import { TerracoIconComponent } from './terraco-icon.component';
import {
  DEFAULT_VISIT_DATE_COUNT,
  VISIT_CONFIRMATION_NOTICE,
  VISIT_WINDOW_OPTIONS,
  type VisitDateOption,
  type VisitFormatKey,
  type VisitScheduleContext,
  type VisitScheduleSelection,
  type VisitWindowKey,
  generateUpcomingVisitDates,
  resolveVisitFormatOptions,
  resolveVisitVenueHint,
} from './visit-schedule.helpers';

let nextPickerInstanceId = 0;

@Component({
  selector: 'app-visit-schedule-picker',
  imports: [M3ChipDirective, M3GroupDirective, M3GroupItemDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    <div class="space-y-3.5" data-testid="visit-schedule-picker">
      <div>
        <span [id]="formatLabelId" [class]="groupLabelClass()">Formato da visita</span>
        <div
          role="group"
          appM3Group
          layout="stack-sm"
          [attr.aria-labelledby]="formatLabelId"
          data-testid="visit-picker-format-group"
        >
          @for (option of formatOptions(); track option.key) {
            @let active = selectedFormatKey() === option.key;
            <button
              type="button"
              appM3GroupItem
              [tone]="tone()"
              [active]="active"
              (click)="selectFormat(option.key)"
              [attr.aria-pressed]="active"
              [attr.data-visit-format]="option.key"
              class="inline-flex min-h-[44px] items-center justify-center px-3.5 py-2 text-center text-ui-meta leading-ui-meta lg:min-h-[38px]"
            >
              <span>{{ option.label }}</span>
            </button>
          }
        </div>
      </div>

      <div>
        <span [id]="dateLabelId" [class]="groupLabelClass()">Melhor dia</span>
        <div
          role="group"
          [attr.aria-labelledby]="dateLabelId"
          data-testid="visit-picker-date-group"
          class="flex flex-wrap items-center gap-2"
        >
          @for (option of dateOptions(); track option.isoDate) {
            @let active = selectedDate().isoDate === option.isoDate;
            <button
              type="button"
              appM3Chip
              [tone]="tone()"
              [active]="active"
              (click)="selectDate(option.isoDate)"
              [attr.aria-pressed]="active"
              [attr.aria-label]="option.ariaLabel"
              [attr.data-visit-date]="option.isoDate"
              class="type-numeric inline-flex min-h-[44px] w-auto items-center px-3.5 py-2 text-left text-ui-meta leading-ui-meta lg:min-h-[38px]"
            >
              <span>{{ option.label }}</span>
            </button>
          }
        </div>
      </div>

      <div>
        <span [id]="windowLabelId" [class]="groupLabelClass()">Período</span>
        <div
          role="group"
          appM3Group
          layout="stack-sm"
          [attr.aria-labelledby]="windowLabelId"
          data-testid="visit-picker-window-group"
        >
          @for (option of windowOptions; track option.key) {
            @let active = selectedWindowKey() === option.key;
            <button
              type="button"
              appM3GroupItem
              [tone]="tone()"
              [active]="active"
              (click)="selectWindow(option.key)"
              [attr.aria-pressed]="active"
              [attr.data-visit-window]="option.key"
              class="type-numeric inline-flex min-h-[44px] items-center justify-center px-3.5 py-2 text-center text-ui-meta leading-ui-meta lg:min-h-[38px]"
            >
              <span>{{ option.label }}</span>
            </button>
          }
        </div>
      </div>

      <div data-testid="visit-picker-note" class="flex items-start gap-2.5 pt-1">
        <app-icon
          [name]="selectedFormatKey() === 'videochamada' ? 'video' : 'map-pin'"
          [svgClass]="noteIconClass()"
        />
        <div class="space-y-0.5 type-ui-meta">
          <p data-testid="visit-picker-venue-hint" [class]="venueHintClass()">
            {{ venueHint() }}
          </p>
          <p data-testid="visit-picker-confirmation-notice" [class]="confirmationNoticeClass()">
            {{ confirmationNotice }}
          </p>
        </div>
      </div>
    </div>
  `,
})
export class VisitSchedulePickerComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly instanceId = ++nextPickerInstanceId;

  readonly tone = input<'dark' | 'light'>('dark');
  readonly referenceDate = input<Date | null>(null);
  readonly schedule = input<VisitScheduleSelection | null>(null);
  readonly visitContext = input<VisitScheduleContext | null>(null);

  readonly scheduleChange = output<VisitScheduleSelection>();

  readonly formatLabelId = `visit-picker-format-${this.instanceId}`;
  readonly dateLabelId = `visit-picker-date-${this.instanceId}`;
  readonly windowLabelId = `visit-picker-window-${this.instanceId}`;

  readonly formatOptions = computed(() => resolveVisitFormatOptions(this.visitContext()));
  readonly windowOptions = VISIT_WINDOW_OPTIONS;
  readonly confirmationNotice = VISIT_CONFIRMATION_NOTICE;

  private readonly browserReferenceDate = signal<Date | null>(null);

  readonly dateOptions = computed<readonly VisitDateOption[]>(() => {
    const ref = this.referenceDate() ?? this.browserReferenceDate() ?? new Date();
    return generateUpcomingVisitDates(ref, DEFAULT_VISIT_DATE_COUNT);
  });

  readonly selectedFormatKey = linkedSignal<VisitScheduleSelection | null, VisitFormatKey>({
    source: this.schedule,
    computation: (schedule, previous) => schedule?.format.key ?? previous?.value ?? 'presencial',
  });

  readonly selectedDateIso = linkedSignal<VisitScheduleSelection | null, string | null>({
    source: this.schedule,
    computation: (schedule, previous) => schedule?.date.isoDate ?? previous?.value ?? null,
  });

  readonly selectedWindowKey = linkedSignal<VisitScheduleSelection | null, VisitWindowKey>({
    source: this.schedule,
    computation: (schedule, previous) => schedule?.window.key ?? previous?.value ?? 'manha',
  });

  readonly selectedFormat = computed(() => {
    const options = this.formatOptions();
    return options.find((option) => option.key === this.selectedFormatKey()) ?? options[0];
  });

  readonly selectedDate = computed<VisitDateOption>(() => {
    const dates = this.dateOptions();
    const chosenIso = this.selectedDateIso();
    return dates.find((option) => option.isoDate === chosenIso) ?? dates[0]!;
  });

  readonly selectedWindow = computed(
    () =>
      this.windowOptions.find((option) => option.key === this.selectedWindowKey()) ??
      this.windowOptions[0],
  );

  readonly selection = computed<VisitScheduleSelection>(() => ({
    format: this.selectedFormat(),
    date: this.selectedDate(),
    window: this.selectedWindow(),
  }));

  readonly venueHint = computed(() =>
    resolveVisitVenueHint(this.selectedFormatKey(), this.visitContext()),
  );

  protected readonly groupLabelClass = computed(() =>
    this.tone() === 'dark'
      ? 'mb-1.5 block type-ui-micro font-medium tracking-wide text-ink-inverse/70'
      : 'mb-1.5 block type-ui-micro font-medium tracking-wide text-ink-muted',
  );

  protected readonly noteIconClass = computed(() =>
    this.tone() === 'dark'
      ? 'mt-0.5 h-4 w-4 shrink-0 text-ink-inverse/75'
      : 'mt-0.5 h-4 w-4 shrink-0 text-ink-muted',
  );

  protected readonly venueHintClass = computed(() =>
    this.tone() === 'dark' ? 'text-ink-inverse' : 'text-ink',
  );

  protected readonly confirmationNoticeClass = computed(() =>
    this.tone() === 'dark' ? 'text-ink-inverse/70' : 'text-ink-muted',
  );

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      afterNextRender(() => {
        if (!this.referenceDate()) {
          this.browserReferenceDate.set(new Date());
        }
      });
    }
  }

  selectFormat(formatKey: VisitFormatKey): void {
    if (this.selectedFormatKey() === formatKey) {
      return;
    }
    this.selectedFormatKey.set(formatKey);
    this.scheduleChange.emit(this.selection());
  }

  selectDate(isoDate: string): void {
    const currentIso = this.schedule()?.date.isoDate ?? this.selectedDateIso();
    if (
      this.selectedDate().isoDate === isoDate &&
      (currentIso === null || currentIso === isoDate)
    ) {
      return;
    }
    this.selectedDateIso.set(isoDate);
    this.scheduleChange.emit(this.selection());
  }

  selectWindow(windowKey: VisitWindowKey): void {
    if (this.selectedWindowKey() === windowKey) {
      return;
    }
    this.selectedWindowKey.set(windowKey);
    this.scheduleChange.emit(this.selection());
  }
}
