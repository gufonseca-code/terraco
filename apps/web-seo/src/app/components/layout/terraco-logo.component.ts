import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

interface StairStep {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

const STAIR_STEPS: readonly StairStep[] = [
  { id: 1, x: 30, y: 13, width: 26 },
  { id: 2, x: 19, y: 27.5, width: 37 },
  { id: 3, x: 8, y: 42, width: 48 },
];

/** Reusable ascending-staircase mark for the Terraço brand. */
@Component({
  selector: 'app-terraco-stairs-mark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      [attr.class]="className()"
      [attr.role]="label() ? 'img' : null"
      [attr.aria-label]="label() ?? null"
      [attr.aria-hidden]="label() ? null : 'true'"
    >
      @for (step of stairSteps; track step.id) {
        <svg:rect
          [attr.x]="step.x"
          [attr.y]="step.y"
          [attr.width]="step.width"
          height="9"
          rx="2.5"
          fill="currentColor"
        />
      }
    </svg>
  `,
})
export class TerracoStairsMarkComponent {
  readonly className = input<string>('h-7 w-7');
  readonly label = input<string | undefined>(undefined);

  readonly stairSteps = STAIR_STEPS;
}

@Component({
  selector: 'app-terraco-logo',
  imports: [RouterLink, TerracoStairsMarkComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/" [class]="linkClasses()" aria-label="Terraço, página inicial">
      @if (showSteps()) {
        <app-terraco-stairs-mark [className]="stepClasses()" />
      }
      <span [class]="wordmarkClasses()">Terraço</span>
    </a>
  `,
})
export class TerracoLogoComponent {
  readonly inverted = input<boolean>(false);
  readonly showSteps = input<boolean>(true);
  readonly className = input<string>('');

  readonly textColor = computed(() => (this.inverted() ? 'text-ink-inverse' : 'text-ink'));

  readonly stepClasses = computed(
    () =>
      `h-7 w-7 transition-colors duration-200 ease-[var(--ease-expressive-return)] ${
        this.inverted()
          ? 'text-ink-inverse'
          : 'text-ink group-hover:text-highlight group-focus-visible:text-highlight'
      }`,
  );

  readonly linkClasses = computed(() =>
    [
      'terraco-logo group inline-flex items-center gap-1.5 rounded-sm py-0.5 shrink-0 transition-transform duration-150 ease-[var(--ease-expressive-return)] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100',
      this.className(),
    ]
      .filter(Boolean)
      .join(' '),
  );

  readonly wordmarkClasses = computed(
    () =>
      `font-display text-2xl font-medium tracking-[-0.015em] leading-[1.15] ${this.textColor()}`,
  );
}
