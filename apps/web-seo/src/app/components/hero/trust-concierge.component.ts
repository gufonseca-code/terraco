import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { ContactChannelMode } from '../../core/lead.types';
import { LiveAnnouncerService } from '../../core/live-announcer.service';
import { UtmService } from '../../core/utm.service';
import {
  M3ButtonDirective,
  M3ChipDirective,
  M3GroupDirective,
  M3GroupItemDirective,
} from '../shared/m3-tactile.directives';
import { OnsiteLeadFormComponent } from '../shared/onsite-lead-form.component';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { VisitSchedulePickerComponent } from '../shared/visit-schedule-picker.component';
import {
  type VisitScheduleSelection,
  buildConciergeVisitMessage,
  createDefaultVisitSchedule,
  downloadVisitIcs,
} from '../shared/visit-schedule.helpers';

export type WhatsAppIntentId = 'plantas' | 'simulacao' | 'visita' | 'duvida';

interface WhatsAppIntentOption {
  readonly id: WhatsAppIntentId;
  readonly label: string;
  readonly message: string;
}

const WHATSAPP_INTENT_OPTIONS: readonly [WhatsAppIntentOption, ...WhatsAppIntentOption[]] = [
  {
    id: 'plantas',
    label: 'Plantas e valores',
    message:
      'Olá! Gostaria de receber plantas e valores atualizados dos lançamentos do Terraço em BH.',
  },
  {
    id: 'simulacao',
    label: 'Simular entrada / FGTS',
    message:
      'Olá! Quero simular entrada, FGTS e condições de pagamento para lançamentos em Belo Horizonte.',
  },
  {
    id: 'visita',
    label: 'Agendar visita',
    message: 'Olá! Gostaria de agendar uma visita presencial em um lançamento do Terraço em BH.',
  },
  {
    id: 'duvida',
    label: 'Tirar uma dúvida',
    message: 'Olá! Tenho uma dúvida sobre os lançamentos residenciais do Terraço em BH.',
  },
];

@Component({
  selector: 'app-trust-concierge',
  imports: [
    M3ButtonDirective,
    M3ChipDirective,
    M3GroupDirective,
    M3GroupItemDirective,
    OnsiteLeadFormComponent,
    TerracoIconComponent,
    VisitSchedulePickerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    <section
      id="como-funciona"
      aria-labelledby="trust-concierge-heading"
      class="terraco-defer-render bg-ink py-12 text-ink-inverse sm:py-16 lg:py-20"
    >
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div class="grid gap-10 lg:grid-cols-12 lg:items-start lg:gap-12 xl:gap-16">
          <div class="lg:col-span-5">
            <h2 id="trust-concierge-heading" class="max-w-md type-display-lg text-ink-inverse">
              Atendimento claro em BH
            </h2>

            <p class="mt-4 max-w-[46ch] type-body-md text-ink-inverse/80 sm:mt-5">
              Plantas, metragens, previsão de entrega e valores ficam abertos na página antes de
              qualquer contato. Quando quiser avançar, você conversa direto com um corretor em Belo
              Horizonte pelo WhatsApp — online ou em visita presencial.
            </p>
          </div>

          <div
            class="border-t border-ink-inverse/15 pt-8 lg:col-span-7 lg:border-t-0 lg:border-l lg:border-ink-inverse/15 lg:pt-0 lg:pl-12 xl:pl-16"
          >
            <h3 class="type-heading-md text-ink-inverse">Quer falar direto sobre o seu plano?</h3>
            <p class="mt-2 max-w-[52ch] type-body-md text-ink-inverse/80">
              Escolha o assunto para abrir o WhatsApp com a mensagem pronta e falar com nossa equipe
              em BH.
            </p>

            <div
              role="group"
              aria-label="Assunto para conversa no WhatsApp"
              class="mt-5 flex flex-wrap gap-2.5 sm:mt-6"
            >
              @for (option of intentOptions; track option.id) {
                @let active = selectedIntentId() === option.id;
                <button
                  type="button"
                  appM3Chip
                  tone="dark"
                  [active]="active"
                  (click)="selectIntent(option.id)"
                  [attr.aria-pressed]="active"
                  class="inline-flex min-h-[44px] w-auto items-center px-4 py-2 text-left text-ui-meta leading-ui-meta sm:text-ui-label"
                >
                  <span>{{ option.label }}</span>
                </button>
              }
            </div>

            <div
              data-testid="home-visit-disclosure"
              [attr.data-expanded]="isVisitIntent()"
              [attr.inert]="isVisitIntent() ? null : true"
              class="terraco-m3-disclosure-panel"
            >
              <div class="terraco-m3-disclosure-body">
                <div class="pt-5">
                  <app-visit-schedule-picker
                    tone="dark"
                    [schedule]="visitSchedule()"
                    (scheduleChange)="onVisitScheduleChange($event)"
                  />
                </div>
              </div>
            </div>

            <div class="mt-6 border-t border-ink-inverse/15 pt-5 sm:mt-7 sm:pt-6">
              <div class="mb-5 flex flex-wrap items-center justify-between gap-2">
                <span class="type-ui-micro font-medium tracking-wide text-ink-inverse/70">
                  Canal de atendimento
                </span>
                <div
                  role="group"
                  appM3Group
                  aria-label="Canal de atendimento"
                  data-testid="home-contact-channel-switch"
                  class="items-center"
                >
                  <button
                    type="button"
                    appM3GroupItem
                    tone="dark"
                    [active]="contactChannel() === 'whatsapp'"
                    (click)="selectChannel('whatsapp')"
                    [attr.aria-pressed]="contactChannel() === 'whatsapp'"
                    data-testid="home-channel-whatsapp"
                    class="inline-flex min-h-[44px] w-auto items-center px-3.5 py-2 text-ui-meta leading-ui-meta lg:min-h-[38px]"
                  >
                    <span>WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    appM3GroupItem
                    tone="dark"
                    [active]="contactChannel() === 'onsite'"
                    (click)="selectChannel('onsite')"
                    [attr.aria-pressed]="contactChannel() === 'onsite'"
                    data-testid="home-channel-onsite"
                    class="inline-flex min-h-[44px] w-auto items-center px-3.5 py-2 text-ui-meta leading-ui-meta lg:min-h-[38px]"
                  >
                    <span>Solicitar no site</span>
                  </button>
                </div>
              </div>

              @if (contactChannel() === 'whatsapp') {
                <p
                  data-testid="home-whatsapp-preview"
                  class="max-w-[54ch] border-l-2 border-highlight pl-4 type-body-md text-ink-inverse/90"
                >
                  “{{ selectedMessage() }}”
                </p>

                <div class="mt-5 flex flex-wrap items-center gap-3">
                  <a
                    [href]="whatsappHref()"
                    target="_blank"
                    rel="noopener noreferrer"
                    appM3Button
                    variant="primary"
                    class="inline-flex min-h-[46px] w-fit items-center justify-center px-6 py-2.5 type-ui-label"
                  >
                    Falar no WhatsApp
                  </a>

                  @if (isVisitIntent()) {
                    <button
                      type="button"
                      appM3Button
                      variant="outline"
                      tone="dark"
                      (click)="onDownloadIcs()"
                      data-testid="home-whatsapp-ics-button"
                      class="inline-flex min-h-[46px] items-center justify-center gap-2 px-5 py-2.5 type-ui-label"
                    >
                      <app-icon name="calendar" svgClass="h-4 w-4 shrink-0 text-ink-inverse/80" />
                      <span>Baixar lembrete (.ics)</span>
                    </button>
                  }
                </div>
              } @else {
                <app-onsite-lead-form
                  tone="dark"
                  launchSlug="terraco-bh"
                  launchName="Lançamentos Terraço em BH"
                  [intent]="selectedIntentId()"
                  source="web-seo:home-concierge"
                  [visitSchedule]="isVisitIntent() ? visitSchedule() : null"
                  [showIcsDownload]="isVisitIntent()"
                  (downloadIcs)="onDownloadIcs()"
                />
              }
            </div>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class TrustConciergeComponent {
  private readonly document = inject(DOCUMENT);
  private readonly utmService = inject(UtmService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);

  readonly intentOptions = WHATSAPP_INTENT_OPTIONS;
  readonly selectedIntentId = signal<WhatsAppIntentId>('plantas');
  readonly contactChannel = signal<ContactChannelMode>('whatsapp');
  readonly visitSchedule = signal<VisitScheduleSelection>(createDefaultVisitSchedule());

  readonly isVisitIntent = computed(() => this.selectedIntentId() === 'visita');

  readonly selectedIntent = computed(
    () =>
      this.intentOptions.find((option) => option.id === this.selectedIntentId()) ??
      this.intentOptions[0],
  );

  readonly selectedMessage = computed(() =>
    this.isVisitIntent()
      ? buildConciergeVisitMessage(this.visitSchedule())
      : this.selectedIntent().message,
  );

  readonly whatsappHref = computed(() => this.utmService.buildWhatsAppUrl(this.selectedMessage()));

  selectIntent(id: WhatsAppIntentId): void {
    this.selectedIntentId.set(id);
    if (id === 'visita') {
      this.liveAnnouncer.announce(`Agendamento de visita selecionado. ${this.selectedMessage()}`);
    }
  }

  selectChannel(channel: ContactChannelMode): void {
    if (this.contactChannel() === channel) {
      return;
    }
    this.contactChannel.set(channel);
    this.liveAnnouncer.announce(
      channel === 'onsite'
        ? 'Canal alterado para solicitar retorno no site.'
        : 'Canal alterado para WhatsApp.',
    );
  }

  onVisitScheduleChange(schedule: VisitScheduleSelection): void {
    this.visitSchedule.set(schedule);
    this.liveAnnouncer.announce(`Mensagem atualizada: ${this.selectedMessage()}`);
  }

  onDownloadIcs(): void {
    const downloaded = downloadVisitIcs(
      {
        launchName: 'Lançamento Terraço em BH',
        slug: 'terraco-bh',
        schedule: this.visitSchedule(),
      },
      this.document,
    );
    if (downloaded) {
      this.liveAnnouncer.announce('Lembrete de visita do Terraço baixado em formato .ics.');
    }
  }
}
