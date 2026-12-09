import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import { SectionJumpDirective } from './section-jump.directive';

export type EditorialLinkTone = 'brand' | 'ink' | 'muted';
export type EditorialLinkSize = 'sm' | 'md';
export type EditorialLinkWeight = 'medium' | 'normal';
export type EditorialLinkArrow = 'right' | 'down' | 'external';

/**
 * Shared editorial action link with optional visually hidden destination context.
 * Satisfies WCAG 2.2 2.4.4 (Link Purpose in Context), 2.4.9 (Link Purpose Link Only),
 * and 2.5.3 (Label in Name) by rendering the visible label first followed by a
 * space-separated screen-reader suffix inside a native anchor element.
 */
@Component({
  selector: 'app-editorial-link',
  imports: [NgTemplateOutlet, RouterLink, SectionJumpDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex w-fit',
  },
  template: `
    <ng-template #linkContent>
      <span>{{ normalizedLabel() }}</span>
      @if (normalizedContext(); as context) {
        <span class="sr-only">{{ ' ' + context }}</span>
      }
      @if (arrow() === 'external') {
        <span aria-hidden="true" class="terraco-link-arrow">↗</span>
      } @else if (arrow() === 'down') {
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          class="h-4 w-4 shrink-0 transition-transform duration-[260ms] ease-[var(--ease-spring-fast)] motion-reduce:transition-none group-hover:translate-y-1 group-focus-visible:translate-y-1 motion-reduce:group-hover:translate-y-0 motion-reduce:group-focus-visible:translate-y-0"
        >
          <path d="M10 4.5v11" />
          <path d="m5.5 11 4.5 4.5 4.5-4.5" />
        </svg>
      } @else {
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
      }
    </ng-template>

    @if (sectionJump(); as targetId) {
      <a
        [href]="'#' + targetId"
        [appSectionJump]="targetId"
        [appSectionJumpFallback]="sectionJumpFallback()"
        [class]="linkClasses()"
      >
        <ng-container *ngTemplateOutlet="linkContent" />
      </a>
    } @else if (href(); as externalHref) {
      <a
        [href]="externalHref"
        [attr.target]="external() ? '_blank' : null"
        [attr.rel]="external() ? 'noopener noreferrer' : null"
        [class]="linkClasses()"
      >
        <ng-container *ngTemplateOutlet="linkContent" />
      </a>
    } @else {
      <a [routerLink]="routerLink()" [queryParams]="queryParams()" [class]="linkClasses()">
        <ng-container *ngTemplateOutlet="linkContent" />
      </a>
    }
  `,
})
export class EditorialLinkComponent {
  readonly label = input.required<string>();
  readonly contextSuffix = input<string>('');
  readonly routerLink = input<string | readonly unknown[] | null>(null);
  readonly queryParams = input<Params | null>(null);
  readonly href = input<string | null>(null);
  readonly external = input<boolean>(false);
  readonly sectionJump = input<string | null>(null);
  readonly sectionJumpFallback = input<string | readonly unknown[] | null>(null);
  readonly tone = input<EditorialLinkTone>('brand');
  readonly size = input<EditorialLinkSize>('sm');
  readonly weight = input<EditorialLinkWeight>('medium');
  readonly groupHoverArrow = input<boolean>(false);
  readonly arrow = input<EditorialLinkArrow>('right');

  readonly normalizedLabel = computed(() => this.label().trim());
  readonly normalizedContext = computed(() => this.contextSuffix().trim());

  readonly linkClasses = computed(() => {
    const base =
      this.arrow() === 'down'
        ? 'terraco-link-editorial group inline-flex w-fit items-center gap-1.5 leading-[1.35]'
        : 'terraco-link-editorial inline-flex w-fit items-center gap-1.5 leading-[1.35]';
    const sizeClass =
      this.size() === 'md'
        ? 'min-h-[44px] text-[14px] sm:min-h-[40px]'
        : 'min-h-[40px] text-[13px]';
    const weightClass = this.weight() === 'normal' ? 'font-normal' : 'font-medium';
    const toneClass =
      this.tone() === 'ink'
        ? 'text-ink hover:text-action-hover focus-visible:text-action-hover'
        : this.tone() === 'muted'
          ? 'text-ink-muted hover:text-ink focus-visible:text-ink'
          : 'text-brand hover:text-brand-hover focus-visible:text-brand-hover';

    return `${base} ${sizeClass} ${weightClass} ${toneClass}`;
  });

  readonly arrowClasses = computed(() =>
    this.groupHoverArrow()
      ? 'terraco-link-arrow h-4 w-4 shrink-0 group-hover:translate-x-1 motion-reduce:group-hover:translate-x-0'
      : 'terraco-link-arrow h-4 w-4 shrink-0',
  );
}
