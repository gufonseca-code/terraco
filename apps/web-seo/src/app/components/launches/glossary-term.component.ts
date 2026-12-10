import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { OutsideClickDirective } from '../shared/outside-click.directive';
import {
  SIMULATOR_GLOSSARY,
  SimulatorGlossaryStateService,
  type SimulatorGlossaryTermId,
} from './launch-simulator.glossary';

let nextGlossaryInstanceId = 0;

export type GlossaryTermVariant = 'heading' | 'icon' | 'inline';

/**
 * Accessible inline glossary trigger and disclosure note for financial/legal terms.
 * Closes on Escape, outside click (via OutsideClickDirective), or opening another term.
 */
@Component({
  selector: 'app-glossary-term',
  imports: [OutsideClickDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': 'hostClass()',
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    <span
      appOutsideClick
      [outsideClickEnabled]="isOpen()"
      (appOutsideClick)="close()"
      [class]="wrapperClass()"
    >
      @if (variant() === 'heading') {
        <span class="flex items-center gap-1.5">
          <ng-content />
          <button
            #triggerBtn
            type="button"
            (click)="toggle()"
            [attr.aria-expanded]="isOpen()"
            [attr.aria-controls]="popoverId"
            [attr.aria-label]="'O que é ' + entry().label + '?'"
            [attr.data-testid]="'glossary-trigger-' + term()"
            class="group -my-2.5 -ml-1.5 inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full"
          >
            <span
              class="type-ui-micro inline-flex h-6 w-6 items-center justify-center rounded-full border border-border-control bg-surface-container-lowest font-medium text-ink-muted transition-colors group-hover:border-ink-muted group-hover:bg-surface-container group-hover:text-ink motion-reduce:transition-none"
            >
              ?
            </span>
          </button>
        </span>
      } @else if (variant() === 'icon') {
        <button
          #triggerBtn
          type="button"
          (click)="toggle()"
          [attr.aria-expanded]="isOpen()"
          [attr.aria-controls]="popoverId"
          [attr.aria-label]="'O que é ' + entry().label + '?'"
          [attr.data-testid]="'glossary-trigger-' + term()"
          class="group -mx-1.5 -my-3 inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full align-middle"
        >
          <span
            class="type-ui-micro inline-flex h-5 w-5 items-center justify-center rounded-full border border-border-control bg-surface-container-lowest font-medium text-ink-muted transition-colors group-hover:border-ink-muted group-hover:bg-surface-container group-hover:text-ink motion-reduce:transition-none"
          >
            ?
          </span>
        </button>
      } @else {
        <button
          #triggerBtn
          type="button"
          (click)="toggle()"
          [attr.aria-expanded]="isOpen()"
          [attr.aria-controls]="popoverId"
          [attr.aria-label]="'Explicação de ' + entry().label"
          [attr.data-testid]="'glossary-trigger-' + term()"
          class="group -my-2.5 inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xs font-medium text-ink transition-colors hover:text-brand motion-reduce:transition-none lg:my-0 lg:inline lg:min-h-0 lg:min-w-0"
        >
          <span
            class="border-b border-dotted border-ink-muted/70 transition-colors group-hover:border-brand motion-reduce:transition-none"
          >
            {{ displayLabel() }}
          </span>
        </button>
      }

      @if (isOpen()) {
        <span
          [id]="popoverId"
          role="note"
          [attr.data-testid]="'glossary-popover-' + term()"
          class="type-ui-meta mt-2 block w-full rounded-md border border-border-subtle bg-elevated px-3.5 py-2.5 text-left font-normal leading-relaxed text-ink-muted shadow-card"
        >
          {{ entry().definition }}
        </span>
      }
    </span>
  `,
})
export class GlossaryTermComponent {
  private readonly glossaryState = inject(SimulatorGlossaryStateService);

  readonly term = input.required<SimulatorGlossaryTermId>();
  readonly variant = input<GlossaryTermVariant>('icon');
  readonly label = input<string | null>(null);

  private readonly triggerBtn = viewChild<ElementRef<HTMLButtonElement>>('triggerBtn');

  protected readonly instanceId = `glossary-popover-${++nextGlossaryInstanceId}`;
  protected readonly popoverId = `${this.instanceId}-note`;

  protected readonly entry = computed(() => SIMULATOR_GLOSSARY[this.term()]);
  protected readonly displayLabel = computed(() => this.label() ?? this.entry().label);
  protected readonly isOpen = computed(
    () => this.glossaryState.activePopoverId() === this.instanceId,
  );

  protected readonly hostClass = computed(() =>
    this.variant() === 'heading' ? 'block' : 'inline',
  );

  protected readonly wrapperClass = computed(() =>
    this.variant() === 'heading' ? 'block' : 'inline',
  );

  toggle(): void {
    this.glossaryState.toggle(this.instanceId);
  }

  close(): void {
    this.glossaryState.close(this.instanceId);
  }

  onEscape(): void {
    if (!this.isOpen()) return;
    this.glossaryState.close(this.instanceId);
    this.triggerBtn()?.nativeElement.focus();
  }
}
