import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ICON_SPRITE_PATH,
  TerracoIconComponent,
  type TerracoIconName,
} from './terraco-icon.component';

const ALL_ICON_NAMES: readonly TerracoIconName[] = [
  'arrow-right',
  'arrow-down',
  'arrow-up-right',
  'chevron-up',
  'chevron-down',
  'chevron-left',
  'chevron-right',
  'chevron-up',
  'close',
  'check',
  'heart',
  'search',
  'map-pin',
  'gallery',
  'expand',
  'download',
  'minus',
  'plus',
  'refresh',
  'calendar',
  'share',
  'sliders',
  'video',
  'whatsapp',
];

describe('TerracoIconComponent', () => {
  let fixture: ComponentFixture<TerracoIconComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TerracoIconComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(TerracoIconComponent);
  });

  it('renders arrow-right via external SVG sprite with default stroke styling and aria-hidden="true"', async () => {
    fixture.componentRef.setInput('name', 'arrow-right');
    await fixture.whenStable();

    const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
    expect(svg).not.toBeNull();
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('fill')).toBe('none');
    expect(svg.getAttribute('stroke')).toBe('currentColor');
    expect(svg.getAttribute('stroke-width')).toBe('1.75');
    expect(svg.getAttribute('stroke-linecap')).toBe('round');
    expect(svg.getAttribute('stroke-linejoin')).toBe('round');
    expect(svg.getAttribute('class')).toBe('h-4 w-4 shrink-0');

    expect(svg.querySelectorAll('path')).toHaveLength(0);
    const useEl = svg.querySelector('use');
    expect(useEl?.getAttribute('href')).toBe(`${ICON_SPRITE_PATH}#arrow-right`);
  });

  it.each<TerracoIconName>(ALL_ICON_NAMES)(
    'renders %s icon with 24x24 viewBox, 1.75 stroke width, and sprite <use> reference',
    async (name) => {
      fixture.componentRef.setInput('name', name);
      await fixture.whenStable();

      const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
      expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
      expect(svg.getAttribute('stroke-width')).toBe('1.75');
      expect(svg.querySelector('use')?.getAttribute('href')).toBe(`${ICON_SPRITE_PATH}#${name}`);
    },
  );

  it('defines a matching <symbol> in public/images/icons-sprite.svg for every TerracoIconName', () => {
    const spritePath = resolve(process.cwd(), 'public/images/icons-sprite.svg');
    const spriteContent = readFileSync(spritePath, 'utf8');
    for (const name of ALL_ICON_NAMES) {
      expect(spriteContent).toContain(`<symbol id="${name}" viewBox="0 0 24 24">`);
    }
  });

  it('applies custom svgClass, strokeWidth, filled, and ariaHidden inputs', async () => {
    fixture.componentRef.setInput('name', 'chevron-down');
    fixture.componentRef.setInput('svgClass', 'terraco-dropdown-chevron h-4 w-4 shrink-0');
    fixture.componentRef.setInput('strokeWidth', '1.75');
    fixture.componentRef.setInput('ariaHidden', false);
    await fixture.whenStable();

    const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
    expect(svg.getAttribute('class')).toBe('terraco-dropdown-chevron h-4 w-4 shrink-0');
    expect(svg.getAttribute('stroke-width')).toBe('1.75');
    expect(svg.getAttribute('aria-hidden')).toBeNull();

    fixture.componentRef.setInput('name', 'heart');
    fixture.componentRef.setInput('filled', true);
    await fixture.whenStable();

    expect(svg.getAttribute('fill')).toBe('currentColor');
    expect(svg.getAttribute('stroke')).toBe('none');
    expect(svg.getAttribute('stroke-width')).toBeNull();
    expect(svg.getAttribute('stroke-linecap')).toBeNull();
    expect(svg.getAttribute('stroke-linejoin')).toBeNull();
  });
});
