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
    expect(svg.getAttribute('viewBox')).toBe('0 0 20 20');
    expect(svg.getAttribute('fill')).toBe('none');
    expect(svg.getAttribute('stroke')).toBe('currentColor');
    expect(svg.getAttribute('stroke-width')).toBe('1.8');
    expect(svg.getAttribute('stroke-linecap')).toBe('round');
    expect(svg.getAttribute('stroke-linejoin')).toBe('round');
    expect(svg.getAttribute('class')).toBe('h-4 w-4 shrink-0');

    const paths = Array.from(svg.querySelectorAll('path')).map((p) => p.getAttribute('d'));
    expect(paths).toEqual(['M4.5 10h11', 'm11 5.5 4.5 4.5-4.5 4.5']);
  });

  it.each<[TerracoIconName, string, number]>([
    ['arrow-right', '0 0 20 20', 2],
    ['chevron-down', '0 0 20 20', 1],
    ['close', '0 0 24 24', 2],
    ['check', '0 0 20 20', 1],
    ['heart', '0 0 24 24', 1],
  ])('renders %s icon with viewBox %s and %d path(s)', async (name, viewBox, pathCount) => {
    fixture.componentRef.setInput('name', name);
    await fixture.whenStable();

    const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
    expect(svg.getAttribute('viewBox')).toBe(viewBox);
    expect(svg.querySelectorAll('path').length).toBe(pathCount);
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
