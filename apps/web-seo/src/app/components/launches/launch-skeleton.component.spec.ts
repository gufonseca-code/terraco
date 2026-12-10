import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LaunchDetailSkeletonComponent } from './launch-skeleton.component';

describe('LaunchDetailSkeletonComponent', () => {
  let fixture: ComponentFixture<LaunchDetailSkeletonComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchDetailSkeletonComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(LaunchDetailSkeletonComponent);
  });

  it('renders an open-canvas max-w-7xl hero skeleton on bg-canvas without a white card wrapper', async () => {
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const section = root.querySelector('section[role="status"][aria-busy="true"]');
    expect(section).not.toBeNull();
    expect(section?.classList.contains('bg-canvas')).toBe(true);

    const container = section?.querySelector('.max-w-7xl');
    expect(container).not.toBeNull();
    expect(section?.querySelector('.max-w-5xl')).toBeNull();
    expect(section?.querySelector('.bg-elevated')).toBeNull();
    expect(section?.querySelector('.terraco-floating-card')).toBeNull();
  });
});
