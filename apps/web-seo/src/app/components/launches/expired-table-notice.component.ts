import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { ExpiredTableInfo } from '../../core';

export type ExpiredTableNoticeVariant = 'banner' | 'compact' | 'inline';

@Component({
  selector: 'app-expired-table-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (variant() === 'inline') {
      <div
        [attr.data-testid]="bannerTestId()"
        class="flex items-start gap-2 text-[13px] leading-snug text-ink-muted"
      >
        <svg
          aria-hidden="true"
          class="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          viewBox="0 0 20 20"
        >
          <rect height="13" rx="2" width="14" x="3" y="4"></rect>
          <path d="M6.5 2.5v3M13.5 2.5v3M3 8h14" stroke-linecap="round"></path>
          <path d="M10 11v2.5M10 15.2h.01" stroke-linecap="round"></path>
        </svg>
        <p>
          {{ expired().label }} vencida em {{ expired().formattedDate }} · {{ messageSuffix() }} ·
          <a
            [href]="whatsappHref()"
            target="_blank"
            rel="noopener noreferrer"
            [attr.data-testid]="linkTestId()"
            class="font-medium text-ink-muted underline underline-offset-2 transition-colors hover:text-ink"
          >
            Pedir tabela vigente no WhatsApp
          </a>
        </p>
      </div>
    } @else if (variant() === 'compact') {
      <div
        role="status"
        [attr.data-testid]="bannerTestId()"
        class="flex items-start gap-2.5 rounded-xl border border-[#F3D9B1] bg-[#FEF7EC] px-3.5 py-2.5 text-[12px] leading-snug text-[#6B4A1B]"
      >
        <svg
          aria-hidden="true"
          class="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          viewBox="0 0 20 20"
        >
          <rect height="13" rx="2" width="14" x="3" y="4"></rect>
          <path d="M6.5 2.5v3M13.5 2.5v3M3 8h14" stroke-linecap="round"></path>
          <path d="M10 11v2.5M10 15.2h.01" stroke-linecap="round"></path>
        </svg>
        <div class="space-y-0.5">
          <p>
            {{ expired().label }} vencida em {{ expired().formattedDate }}. {{ messageSuffix() }}
          </p>
          <p>
            <a
              [href]="whatsappHref()"
              target="_blank"
              rel="noopener noreferrer"
              [attr.data-testid]="linkTestId()"
              class="font-medium text-[#6B4A1B] underline underline-offset-2 transition-colors hover:text-[#4A3210]"
            >
              Pedir tabela vigente no WhatsApp
            </a>
          </p>
        </div>
      </div>
    } @else {
      <div
        role="status"
        [attr.data-testid]="bannerTestId()"
        class="flex flex-col gap-2 rounded-xl border border-[#F3D9B1] bg-[#FEF7EC] px-4 py-2.5 text-[13px] text-[#6B4A1B] sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="flex items-center gap-2.5">
          <svg
            aria-hidden="true"
            class="h-4 w-4 shrink-0 text-[#B45309]"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            viewBox="0 0 20 20"
          >
            <rect height="13" rx="2" width="14" x="3" y="4"></rect>
            <path d="M6.5 2.5v3M13.5 2.5v3M3 8h14" stroke-linecap="round"></path>
            <path d="M10 11v2.5M10 15.2h.01" stroke-linecap="round"></path>
          </svg>
          <span>
            {{ expired().label }} vencida em {{ expired().formattedDate }}. {{ messageSuffix() }}
          </span>
        </div>
        <a
          [href]="whatsappHref()"
          target="_blank"
          rel="noopener noreferrer"
          [attr.data-testid]="linkTestId()"
          class="shrink-0 whitespace-nowrap font-medium text-[#6B4A1B] underline underline-offset-2 transition-colors hover:text-[#4A3210]"
        >
          Pedir tabela vigente no WhatsApp
        </a>
      </div>
    }
  `,
})
export class ExpiredTableNoticeComponent {
  readonly expired = input.required<ExpiredTableInfo>();
  readonly whatsappHref = input.required<string>();
  readonly variant = input<ExpiredTableNoticeVariant>('banner');
  readonly messageSuffix = input<string>('Os valores exibidos são referência anterior.');
  readonly bannerTestId = input<string | null>(null);
  readonly linkTestId = input<string | null>(null);
}
