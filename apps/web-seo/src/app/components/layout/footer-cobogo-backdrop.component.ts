import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Full-bleed Risograph-style architectural SVG backdrop for the site footer.
 * Combines an 8-petal Brazilian floral cobogó tile grid in terracotta clay,
 * golden-hour backlit glow, overhanging Urban Leaf Green tropical branches,
 * and subtle soy-ink grain — loaded lazily as a static SVG asset so routes do
 * not inline ~10 KB of decorative SVG markup into every SSR HTML response.
 */
@Component({
  selector: 'app-footer-cobogo-backdrop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'pointer-events-none absolute inset-0 block overflow-hidden select-none',
    'aria-hidden': 'true',
  },
  template: `
    <img
      src="/images/footer-cobogo-backdrop.svg"
      alt=""
      aria-hidden="true"
      width="1440"
      height="340"
      loading="lazy"
      decoding="async"
      class="block h-full w-full object-cover object-left"
    />
  `,
})
export class FooterCobogoBackdropComponent {}
