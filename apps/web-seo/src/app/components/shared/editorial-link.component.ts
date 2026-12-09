import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';

export type EditorialLinkTone = 'brand' | 'ink';
export type EditorialLinkSize = 'sm' | 'md';
export type EditorialLinkWeight = 'medium' | 'normal';

/**
 * Shared editorial action link with visually hidden destination context.
 * Satisfies WCAG 2.2 2.4.4 (Link Purpose in Context), 2.4.9 (Link Purpose Link Only),
 * and 2.5.3 (Label in Name) by rendering the visible label first followed by a
 * space-separated screen-reader suffix inside a native anchor element.
 */
@Component({
  selector: 'app-editorial-link',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex w-fit',
  },
  template: `
    <a [routerLink]="routerLink()" [queryParams]="queryParams()" [class]="linkClasses()">
      <span>{{ normalizedLabel() }}</span>
      @if (normalizedContext(); as context) {
        <span class="sr-only">{{ ' ' + context }}</span>
      }
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        [class]="arrowClasses()"
      >
        <path d="M4.5 10h11" />
        <path d="m11 5.5 4.5 4.5-4.5 4.5" />
      </svg>
    </a>
  `,
})
export class EditorialLinkComponent {
  readonly label = input.required<string>();
  readonly contextSuffix = input.required<string>();
  readonly routerLink = input.required<string | readonly unknown[]>();
  readonly queryParams = input<Params | null>(null);
  readonly tone = input<EditorialLinkTone>('brand');
  readonly size = input<EditorialLinkSize>('sm');
  readonly weight = input<EditorialLinkWeight>('medium');
  readonly groupHoverArrow = input<boolean>(false);

  readonly normalizedLabel = computed(() => this.label().trim());
  readonly normalizedContext = computed(() => this.contextSuffix().trim());

  readonly linkClasses = computed(() => {
    const base = 'terraco-link-editorial inline-flex w-fit items-center gap-1.5 leading-ui-label';
    const sizeClass =
      this.size() === 'md'
        ? 'min-h-[44px] text-ui-label sm:min-h-[40px]'
        : 'min-h-[40px] text-ui-meta';
    const weightClass = this.weight() === 'normal' ? 'font-normal' : 'font-medium';
    const toneClass =
      this.tone() === 'ink'
        ? 'text-ink hover:text-action-hover focus-visible:text-action-hover'
        : 'text-brand hover:text-brand-hover focus-visible:text-brand-hover';

    return `${base} ${sizeClass} ${weightClass} ${toneClass}`;
  });

  readonly arrowClasses = computed(() =>
    this.groupHoverArrow()
      ? 'terraco-link-arrow h-4 w-4 shrink-0 group-hover:translate-x-1 motion-reduce:group-hover:translate-x-0'
      : 'terraco-link-arrow h-4 w-4 shrink-0',
  );
}
