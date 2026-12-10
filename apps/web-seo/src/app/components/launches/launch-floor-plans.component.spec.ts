import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import postcss, { type AtRule, type Rule } from 'postcss';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { LaunchFloorPlansComponent } from './launch-floor-plans.component';

function collectComponentCss(): string {
  return Array.from(document.head.querySelectorAll('style'))
    .map((styleEl) => styleEl.textContent ?? '')
    .join('\n');
}

describe('LaunchFloorPlansComponent', () => {
  let fixture: ComponentFixture<LaunchFloorPlansComponent>;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [LaunchFloorPlansComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const launchWithPlans = LANCAMENTOS.find((item) => (item.plantas?.length ?? 0) > 0);
    if (!launchWithPlans) {
      throw new Error('Expected at least one launch fixture with floor plans');
    }

    fixture = TestBed.createComponent(LaunchFloorPlansComponent);
    fixture.componentRef.setInput('item', launchWithPlans);
    await fixture.whenStable();
  });

  it('renders floor plan items and guards .m3e-plan-item:active under prefers-reduced-motion', () => {
    const planItems = fixture.nativeElement.querySelectorAll('.m3e-plan-item');
    expect(planItems.length).toBeGreaterThan(0);

    const root = postcss.parse(collectComponentCss());

    let activeBorderRadius: string | undefined;
    let activeScaleTransform: string | undefined;
    let reducedMotionActiveTransition: string | undefined;
    let reducedMotionActiveTransform: string | undefined;
    let reducedMotionActiveBorderRadius: string | undefined;

    root.walkRules((rule: Rule) => {
      const parent = rule.parent;
      const inReducedMotion =
        parent?.type === 'atrule' &&
        (parent as AtRule).name === 'media' &&
        (parent as AtRule).params.includes('prefers-reduced-motion: reduce');

      const selectors = rule.selectors;
      const matchesActive = selectors.some((sel) =>
        /\.m3e-plan-item(?:\[[^\]]+\])?:active$/.test(sel),
      );

      if (!matchesActive) {
        return;
      }

      rule.walkDecls((decl) => {
        if (inReducedMotion) {
          if (decl.prop === 'transition') reducedMotionActiveTransition = decl.value;
          if (decl.prop === 'transform') reducedMotionActiveTransform = decl.value;
          if (decl.prop === 'border-radius') reducedMotionActiveBorderRadius = decl.value;
        } else {
          if (decl.prop === 'border-radius') activeBorderRadius = decl.value;
          if (decl.prop === 'transform') activeScaleTransform = decl.value;
        }
      });
    });

    expect(activeBorderRadius).toBe('var(--radius-m3-md)');
    expect(activeScaleTransform).toBe('scale(0.985)');
    expect(reducedMotionActiveTransition).toBe('none');
    expect(reducedMotionActiveTransform).toBe('none');
    expect(reducedMotionActiveBorderRadius).toBeUndefined();
  });
});
