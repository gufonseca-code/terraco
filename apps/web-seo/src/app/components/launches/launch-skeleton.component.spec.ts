import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  LaunchCardSkeletonComponent,
  LaunchDetailSkeletonComponent,
} from './launch-skeleton.component';

describe('LaunchCardSkeletonComponent', () => {
  it('renders decorative placeholders as aria-hidden without role="status" or aria-busy="true"', async () => {
    TestBed.configureTestingModule({
      imports: [LaunchCardSkeletonComponent],
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(LaunchCardSkeletonComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const article = root.querySelector('article[aria-hidden="true"]');
    expect(article).not.toBeNull();
    expect(root.querySelector('[role="status"]')).toBeNull();
    expect(root.querySelector('[aria-busy="true"]')).toBeNull();
  });
});

describe('LaunchDetailSkeletonComponent', () => {
  let fixture: ComponentFixture<LaunchDetailSkeletonComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchDetailSkeletonComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(LaunchDetailSkeletonComponent);
  });

  it('renders an open-canvas max-w-7xl hero skeleton on bg-canvas as aria-hidden without role="status" or aria-busy="true"', async () => {
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const section = root.querySelector('section[aria-hidden="true"]');
    expect(section).not.toBeNull();
    expect(section?.classList.contains('bg-canvas')).toBe(true);
    expect(root.querySelector('[role="status"]')).toBeNull();
    expect(root.querySelector('[aria-busy="true"]')).toBeNull();

    const container = section?.querySelector('.max-w-7xl');
    expect(container).not.toBeNull();
    expect(section?.querySelector('.max-w-5xl')).toBeNull();
    expect(section?.querySelector('.bg-elevated')).toBeNull();
    expect(section?.querySelector('.terraco-floating-card')).toBeNull();
  });
});
