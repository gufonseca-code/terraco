import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildResponsiveSrcset,
  TERRACO_IMAGE_INTRINSIC_WIDTHS,
  TERRACO_IMAGE_WIDTH_VARIANTS,
  terracoImageLoader,
} from './app.config';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
const LAUNCH_IMAGES_DIR = path.join(PUBLIC_DIR, 'images/lancamentos');
const VARIANT_SUFFIX_RE = /-\d+w\.webp$/i;

function listOriginalLaunchWebps(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listOriginalLaunchWebps(fullPath));
    } else if (
      entry.isFile() &&
      entry.name.endsWith('.webp') &&
      !VARIANT_SUFFIX_RE.test(entry.name)
    ) {
      const relPath = `/${path.relative(PUBLIC_DIR, fullPath).split(path.sep).join('/')}`;
      results.push(relPath);
    }
  }
  return results.sort();
}

describe('terracoImageLoader', () => {
  it('selects the smallest available cover variant >= requested width', () => {
    expect(
      terracoImageLoader({
        src: '/images/lancamentos/prime-view/cover.webp',
        width: 180,
      }),
    ).toBe('/images/lancamentos/prime-view/cover-200w.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/prime-view/cover.webp',
        width: 400,
      }),
    ).toBe('/images/lancamentos/prime-view/cover-400w.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/prime-view/cover.webp',
        width: 500,
      }),
    ).toBe('/images/lancamentos/prime-view/cover-640w.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/horizon/cover.webp',
        width: 640,
      }),
    ).toBe('/images/lancamentos/horizon/cover.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/upside-square/cover.webp',
        width: 350,
      }),
    ).toBe('/images/lancamentos/upside-square/cover-400w.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/brumadinho-165/cover.webp',
        width: 640,
      }),
    ).toBe('/images/lancamentos/brumadinho-165/cover-640w.webp');
  });

  it('falls back to original src when width is omitted, non-positive, or exceeds largest variant', () => {
    const coverSrc = '/images/lancamentos/prime-view/cover.webp';
    expect(terracoImageLoader({ src: coverSrc })).toBe(coverSrc);
    expect(terracoImageLoader({ src: coverSrc, width: 0 })).toBe(coverSrc);
    expect(terracoImageLoader({ src: coverSrc, width: -100 })).toBe(coverSrc);
    expect(terracoImageLoader({ src: coverSrc, width: 800 })).toBe(coverSrc);

    const gallerySrc = '/images/lancamentos/prime-view/piscina.webp';
    expect(terracoImageLoader({ src: gallerySrc, width: 400 })).toBe(gallerySrc);
  });

  it('falls back to original src for unmapped local paths, remote URLs, and prototype keys', () => {
    const unmappedLocal = '/images/lancamentos/unknown/missing.webp';
    expect(terracoImageLoader({ src: unmappedLocal, width: 400 })).toBe(unmappedLocal);

    const remoteUrl = 'https://firebasestorage.googleapis.com/v0/b/terraco/o/gallery.webp';
    expect(terracoImageLoader({ src: remoteUrl, width: 400 })).toBe(remoteUrl);

    expect(terracoImageLoader({ src: 'toString', width: 400 })).toBe('toString');
  });

  it('registers 100% of original WebP assets in public/images/lancamentos/ and keeps every variant on disk', () => {
    const originalWebps = listOriginalLaunchWebps(LAUNCH_IMAGES_DIR);
    expect(originalWebps.length).toBeGreaterThan(0);

    for (const src of originalWebps) {
      expect(
        Object.hasOwn(TERRACO_IMAGE_WIDTH_VARIANTS, src),
        `Missing manifest entry for original WebP: ${src}`,
      ).toBe(true);
      expect(
        Object.hasOwn(TERRACO_IMAGE_INTRINSIC_WIDTHS, src),
        `Missing intrinsic width entry for original WebP: ${src}`,
      ).toBe(true);
    }

    for (const [src, widths] of Object.entries(TERRACO_IMAGE_WIDTH_VARIANTS)) {
      const sourceFile = path.join(PUBLIC_DIR, src.replace(/^\//, ''));
      expect(existsSync(sourceFile), `Missing source image: ${sourceFile}`).toBe(true);

      const intrinsicWidth = TERRACO_IMAGE_INTRINSIC_WIDTHS[src];
      expect(
        typeof intrinsicWidth === 'number' &&
          Number.isInteger(intrinsicWidth) &&
          intrinsicWidth > 0,
        `Invalid intrinsic width for ${src}: ${String(intrinsicWidth)}`,
      ).toBe(true);

      for (const width of widths) {
        expect(
          width,
          `Variant width ${width} should be strictly smaller than intrinsic width ${intrinsicWidth} for ${src}`,
        ).toBeLessThan(intrinsicWidth!);
        const variantSrc = terracoImageLoader({ src, width });
        const variantFile = path.join(PUBLIC_DIR, variantSrc.replace(/^\//, ''));
        expect(existsSync(variantFile), `Missing variant image: ${variantFile}`).toBe(true);
      }
    }
  });
});

describe('buildResponsiveSrcset', () => {
  it('combines generated variants with intrinsic width in ascending order without inflated descriptors', () => {
    expect(buildResponsiveSrcset('/images/lancamentos/horizon/cover.webp')).toBe(
      '200w, 400w, 640w',
    );
    expect(buildResponsiveSrcset('/images/lancamentos/prime-view/cover.webp')).toBe(
      '200w, 400w, 640w, 800w',
    );
    expect(buildResponsiveSrcset('/images/lancamentos/upside-square/cover.webp')).toBe(
      '200w, 400w, 640w',
    );
    expect(buildResponsiveSrcset('/images/lancamentos/brumadinho-165/cover.webp')).toBe(
      '200w, 400w, 640w, 800w',
    );
  });

  it('returns undefined for zero-variant, unmapped, remote, and prototype-key paths', () => {
    expect(
      buildResponsiveSrcset('/images/lancamentos/brumadinho-165/layout-01.webp'),
    ).toBeUndefined();
    expect(
      buildResponsiveSrcset('/images/lancamentos/upside-square/grab-and-go.webp'),
    ).toBeUndefined();
    expect(buildResponsiveSrcset('/images/lancamentos/unknown/missing.webp')).toBeUndefined();
    expect(
      buildResponsiveSrcset('https://firebasestorage.googleapis.com/v0/b/terraco/o/gallery.webp'),
    ).toBeUndefined();
    expect(buildResponsiveSrcset('toString')).toBeUndefined();
  });

  it('never emits duplicate resolved URLs or descriptors exceeding intrinsic width across the entire manifest', () => {
    for (const [src, variants] of Object.entries(TERRACO_IMAGE_WIDTH_VARIANTS)) {
      const srcset = buildResponsiveSrcset(src);
      if (variants.length === 0) {
        expect(srcset, `Expected undefined srcset for zero-variant image ${src}`).toBeUndefined();
        continue;
      }

      expect(srcset, `Expected non-empty srcset for ${src}`).toBeDefined();
      const descriptors = srcset!.split(',').map((entry) => entry.trim());
      const widths = descriptors.map((entry) => Number(entry.replace(/w$/, '')));
      const intrinsicWidth = TERRACO_IMAGE_INTRINSIC_WIDTHS[src]!;

      expect(widths).toEqual([...widths].sort((a, b) => a - b));
      expect(new Set(widths).size).toBe(widths.length);
      expect(Math.max(...widths)).toBeLessThanOrEqual(intrinsicWidth);

      const resolvedUrls = widths.map((width) => terracoImageLoader({ src, width }));
      expect(
        new Set(resolvedUrls).size,
        `Duplicate resolved URLs in srcset for ${src}: ${resolvedUrls.join(', ')}`,
      ).toBe(resolvedUrls.length);
    }
  });
});
