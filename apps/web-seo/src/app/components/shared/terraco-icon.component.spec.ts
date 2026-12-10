import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TerracoIconComponent, type TerracoIconName } from './terraco-icon.component';

describe('TerracoIconComponent', () => {
  let fixture: ComponentFixture<TerracoIconComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TerracoIconComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(TerracoIconComponent);
  });

  it('renders arrow-right with default stroke styling and aria-hidden="true"', async () => {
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

    const paths = Array.from(svg.querySelectorAll('path')).map((p) => p.getAttribute('d'));
    expect(paths).toEqual(['M5 12h14', 'm12 5 7 7-7 7']);
  });

  it.each<[TerracoIconName, number]>([
    ['arrow-right', 2],
    ['arrow-down', 2],
    ['arrow-up-right', 2],
    ['chevron-down', 1],
    ['chevron-left', 1],
    ['chevron-right', 1],
    ['close', 2],
    ['check', 1],
    ['heart', 1],
    ['search', 2],
    ['map-pin', 2],
    ['gallery', 3],
    ['expand', 4],
    ['calendar', 4],
    ['share', 5],
    ['video', 2],
    ['whatsapp', 1],
  ])(
    'renders %s icon with 24x24 viewBox, 1.75 stroke width, and %d path(s)',
    async (name, pathCount) => {
      fixture.componentRef.setInput('name', name);
      await fixture.whenStable();

      const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
      expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
      expect(svg.getAttribute('stroke-width')).toBe('1.75');
      expect(svg.querySelectorAll('path').length).toBe(pathCount);
    },
  );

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
