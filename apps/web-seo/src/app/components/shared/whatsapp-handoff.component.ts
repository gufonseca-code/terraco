import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { UtmService } from '../../core/utm.service';
import { M3ButtonDirective, type M3ButtonVariant } from './m3-tactile.directives';

export type WhatsAppHandoffTone = 'dark' | 'light';
export type WhatsAppHandoffLayout = 'band' | 'compact-below';

/**
 * Shared WhatsApp conversion handoff component.
 * Derives both the visible quoted message preview and the `wa.me` URL
 * (via `UtmService.buildWhatsAppUrl`) from the single `message` input so
 * displayed text and encoded payload can never drift.
 */
@Component({
  selector: 'app-whatsapp-handoff',
  imports: [M3ButtonDirective],
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (layout() === 'compact-below') {
      <div class="space-y-2.5 sm:space-y-3">
        <a
          [href]="href()"
          target="_blank"
          rel="noopener noreferrer"
          [attr.data-testid]="ctaTestId()"
          appM3Button
          [variant]="buttonVariant()"
          class="flex min-h-[44px] w-full items-center justify-center px-4 py-2 text-center text-ui-meta leading-compact sm:min-h-[48px] sm:px-6 sm:py-2.5 sm:text-ui-label sm:leading-label"
        >
          {{ ctaLabel() }}
        </a>

        <div [class]="compactPreviewWrapperClasses()">
          <p [class]="compactCaptionLabelClasses()">Mensagem pronta no WhatsApp:</p>
          <p [attr.data-testid]="previewTestId()" [class]="compactPreviewTextClasses()">
            “{{ message() }}”
          </p>
        </div>
      </div>
    } @else {
      <div>
        @if (trimmedContextNote(); as note) {
          <p [class]="contextNoteClasses()">
            {{ note }}
          </p>
        }

        <p [attr.data-testid]="previewTestId()" [class]="bandPreviewClasses()">“{{ message() }}”</p>

        <a
          [href]="href()"
          target="_blank"
          rel="noopener noreferrer"
          [attr.data-testid]="ctaTestId()"
          appM3Button
          [variant]="buttonVariant()"
          [class]="bandCtaClasses()"
        >
          {{ ctaLabel() }}
        </a>
      </div>
    }
  `,
})
export class WhatsAppHandoffComponent {
  private readonly utmService = inject(UtmService);

  readonly message = input.required<string>();
  readonly ctaLabel = input.required<string>();
  readonly tone = input<WhatsAppHandoffTone>('dark');
  readonly layout = input<WhatsAppHandoffLayout>('band');
  readonly buttonVariant = input<M3ButtonVariant>('primary');
  readonly ctaTestId = input<string | null>(null);
  readonly previewTestId = input<string | null>(null);
  readonly contextNote = input<string | null>(null);

  readonly href = computed(() => this.utmService.buildWhatsAppUrl(this.message()));

  protected readonly trimmedContextNote = computed(() => {
    const raw = this.contextNote()?.trim();
    return raw ? raw : null;
  });

  protected readonly contextNoteClasses = computed(() =>
    this.tone() === 'dark'
      ? 'mb-3.5 max-w-[56ch] text-ui-label font-normal leading-body text-ink-inverse/80 sm:text-body-sm'
      : 'mb-3 max-w-[56ch] text-ui-meta font-normal leading-body text-ink-muted sm:text-ui-label',
  );

  protected readonly bandPreviewClasses = computed(() =>
    this.tone() === 'dark'
      ? 'max-w-[54ch] border-l-2 border-highlight pl-4 text-body-sm font-normal leading-body text-ink-inverse/90'
      : 'max-w-[56ch] border-l-2 border-highlight pl-4 text-ui-meta font-normal leading-prose text-ink sm:text-ui-label',
  );

  protected readonly bandCtaClasses = computed(() =>
    this.tone() === 'dark'
      ? 'mt-5 inline-flex min-h-[46px] w-fit items-center justify-center px-6 py-2.5 text-ui-label leading-label'
      : 'mt-3.5 flex min-h-[44px] w-full items-center justify-center px-5 py-2.5 text-center text-ui-meta leading-label',
  );

  protected readonly compactPreviewWrapperClasses = computed(() =>
    this.tone() === 'dark'
      ? 'border-l-2 border-highlight pl-3.5 py-0.5'
      : 'border-l-2 border-action pl-3.5 py-0.5',
  );

  protected readonly compactCaptionLabelClasses = computed(() =>
    this.tone() === 'dark'
      ? 'mb-0.5 text-ui-xs font-medium leading-label text-ink-inverse/75 sm:text-ui-caption'
      : 'mb-0.5 text-ui-xs font-medium leading-label text-ink-muted sm:text-ui-caption',
  );

  protected readonly compactPreviewTextClasses = computed(() =>
    this.tone() === 'dark'
      ? 'max-w-[54ch] text-ui-caption font-normal italic leading-copy text-ink-inverse/90 sm:text-ui-meta'
      : 'max-w-[54ch] text-ui-caption font-normal italic leading-copy text-ink sm:text-ui-meta',
  );
}
