#!/usr/bin/env node
/**
 * Terraço Media Optimization & Firebase Storage Upload Pipeline
 *
 * 1. Scans launch images (`apps/web-seo/public/images/lancamentos/**`),
 *    site images (`apps/web-seo/public/images/*`), and PDF books/plantas
 *    (`apps/web-seo/public/docs/**` and `assets/docs/**`).
 * 2. Converts all raster images (.jpg, .jpeg, .png, .avif, .tiff, .webp) to
 *    lean `.webp` using `sharp`.
 * 3. Uploads optimized `.webp` images and `.pdf` documents to Firebase Storage
 *    (free-tier eligible region: us-central1 / us-west1 / us-east1) and outputs
 *    public URLs into `scripts/media-manifest.json`.
 *
 * Usage:
 *   node scripts/optimize-and-upload-media.mjs --dry-run
 *   node scripts/optimize-and-upload-media.mjs --local-only
 *   node scripts/optimize-and-upload-media.mjs --emulator
 *   node scripts/optimize-and-upload-media.mjs --bucket terraco-a5ff7.firebasestorage.app
 */

import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { getStorage } from 'firebase-admin/storage';
import { loadBairros } from './catalog-loader.mjs';
import {
  ROOT_DIR,
  ensureEmulatorHost,
  ensureFirebaseApp,
  parseCliArgs,
  resolveProjectId,
} from './lib/script-utils.mjs';

const FREE_TIER_REGIONS = new Set(['us-central1', 'us-west1', 'us-east1']);
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.tiff']);
const IMAGE_VARIANT_WIDTHS = [400, 480, 640, 800, 1200];
const COMPACT_VARIANT_MAX_BYTES = new Map([
  [400, 30 * 1024],
  [480, 36 * 1024],
  [640, 44 * 1024],
]);
const COMPACT_VARIANT_START_QUALITY_CAP = 76;
const COMPACT_VARIANT_MIN_QUALITY = 36;
const COMPACT_VARIANT_QUALITY_STEP = 4;
const VARIANT_FILENAME_RE = /-\d+w\.webp$/i;
const PDF_EXTENSION = '.pdf';

const LAUNCH_IMAGES_DIR = path.join(ROOT_DIR, 'apps/web-seo/public/images/lancamentos');
const SITE_IMAGES_DIR = path.join(ROOT_DIR, 'apps/web-seo/public/images');
const PUBLIC_DIR = path.join(ROOT_DIR, 'apps/web-seo/public');
const OG_IMAGES_DIR = path.join(ROOT_DIR, 'apps/web-seo/public/images/og');
const VARIANT_MANIFEST_TS_PATH = path.join(
  ROOT_DIR,
  'apps/web-seo/src/app/image-variants.generated.ts',
);
const DEFAULT_OG_SOURCE_PATH = path.join(LAUNCH_IMAGES_DIR, 'prime-view/cover.webp');
const OG_IMAGE_WIDTH = 1200;
const OG_IMAGE_HEIGHT = 630;
const OG_IMAGE_MAX_BYTES = 200 * 1024;
const DOCS_SEARCH_DIRS = [
  path.join(ROOT_DIR, 'apps/web-seo/public/docs'),
  path.join(ROOT_DIR, 'assets/docs'),
];
const CACHE_DIR = path.join(ROOT_DIR, 'scripts/.media-cache');
const MANIFEST_PATH = path.join(ROOT_DIR, 'scripts/media-manifest.json');

function parseArgs(argv) {
  const values = parseCliArgs(argv, {
    'dry-run': { type: 'boolean', default: false },
    'local-only': { type: 'boolean', default: false },
    'write-local': { type: 'boolean', default: false },
    emulator: { type: 'boolean', default: false },
    'gcs-url': { type: 'boolean', default: false },
    quality: { type: 'string' },
    'max-width': { type: 'string' },
    project: { type: 'string' },
    bucket: { type: 'string' },
  });

  return {
    dryRun: Boolean(values['dry-run']),
    localOnly: Boolean(values['local-only']),
    writeLocal: Boolean(values['write-local']),
    emulator: Boolean(values.emulator),
    gcsUrl: Boolean(values['gcs-url']),
    quality: typeof values.quality === 'string' && values.quality ? Number(values.quality) : 82,
    maxWidth:
      typeof values['max-width'] === 'string' && values['max-width']
        ? Number(values['max-width'])
        : 1920,
    projectId:
      typeof values.project === 'string' && values.project
        ? values.project
        : process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || '',
    bucket:
      typeof values.bucket === 'string' && values.bucket
        ? values.bucket
        : process.env.FIREBASE_STORAGE_BUCKET || '',
  };
}

async function resolveProjectConfig(args) {
  const projectId = await resolveProjectId(args.projectId);
  const bucket = args.bucket || `${projectId}.firebasestorage.app`;
  return { projectId, bucket };
}

async function walkFiles(dir) {
  if (!existsSync(dir)) return [];
  const entries = await readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkFiles(fullPath)));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

function buildPublicUrl({ bucket, storagePath, emulatorHost, useGcsUrl }) {
  if (emulatorHost) {
    const host = emulatorHost.replace(/^https?:\/\//, '');
    return `http://${host}/v0/b/${bucket}/o/${encodeURIComponent(storagePath)}?alt=media`;
  }
  if (useGcsUrl) {
    return `https://storage.googleapis.com/${bucket}/${storagePath}`;
  }
  return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(storagePath)}?alt=media`;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function convertToWebp(sourcePath, quality, maxWidth) {
  const inputStat = await stat(sourcePath);
  const pipeline = sharp(sourcePath).rotate().resize({
    width: maxWidth,
    withoutEnlargement: true,
    fit: 'inside',
  });

  const { data, info } = await pipeline
    .webp({ quality, effort: 5 })
    .toBuffer({ resolveWithObject: true });

  return {
    buffer: data,
    width: info.width,
    height: info.height,
    originalBytes: inputStat.size,
    webpBytes: data.length,
  };
}

async function convertToOgJpeg(sourcePath, { quality = 82, maxBytes = OG_IMAGE_MAX_BYTES } = {}) {
  const inputStat = await stat(sourcePath);
  let currentQuality = Math.min(90, Math.max(50, quality));
  let result = null;

  while (currentQuality >= 45) {
    const { data, info } = await sharp(sourcePath)
      .rotate()
      .resize(OG_IMAGE_WIDTH, OG_IMAGE_HEIGHT, {
        fit: 'cover',
        position: 'attention',
      })
      .jpeg({
        quality: currentQuality,
        progressive: true,
        mozjpeg: true,
      })
      .toBuffer({ resolveWithObject: true });

    result = {
      buffer: data,
      width: info.width,
      height: info.height,
      originalBytes: inputStat.size,
      jpegBytes: data.length,
      quality: currentQuality,
    };

    if (data.length <= maxBytes) {
      return result;
    }
    currentQuality -= 5;
  }

  throw new Error(
    `Generated OG JPEG for "${path.relative(ROOT_DIR, sourcePath)}" exceeds ${formatBytes(maxBytes)} (${formatBytes(result.jpegBytes)} at quality ${result.quality}).`,
  );
}

function inferSlugAndTargetForLaunchImage(filePath) {
  const rel = path.relative(LAUNCH_IMAGES_DIR, filePath);
  const parts = rel.split(path.sep);
  const parsed = path.parse(filePath);
  const webpFilename = `${parsed.name}.webp`;

  // Supports both `lancamentos/prime-view.webp` (cover) and `lancamentos/prime-view/fachada.jpg`
  if (parts.length === 1) {
    const slug = parsed.name;
    return {
      slug,
      kind: 'cover',
      localPath: `/images/lancamentos/${webpFilename}`,
      storagePath: `launches/${slug}/images/${webpFilename}`,
    };
  }

  const slug = parts[0];
  const nestedName = parts
    .slice(1)
    .join('-')
    .replace(/\.[^.]+$/, '.webp');
  const isCover = parsed.name === 'cover' || parsed.name === 'capa' || parsed.name === slug;
  const isPlanta = /^(planta-|layout-)/i.test(parsed.name);
  const kind = isCover ? 'cover' : isPlanta ? 'planta' : 'gallery';
  const relPosix = rel
    .split(path.sep)
    .join('/')
    .replace(/\.[^.]+$/, '.webp');
  return {
    slug,
    kind,
    localPath: `/images/lancamentos/${relPosix}`,
    storagePath: `launches/${slug}/images/${nestedName}`,
  };
}

function inferSlugAndTargetForDoc(baseDir, filePath) {
  const rel = path.relative(baseDir, filePath);
  const parts = rel.split(path.sep);
  const parsed = path.parse(filePath);

  if (parts.length >= 2) {
    const slug = parts[0];
    const filename = parts.slice(1).join('-');
    const lower = filename.toLowerCase();
    const kind = lower.includes('book') ? 'book' : 'planta';
    return {
      slug,
      kind,
      titulo: parsed.name.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      storagePath: `launches/${slug}/docs/${filename}`,
    };
  }

  // Flat filename convention: `<slug>-book.pdf` or `<slug>-planta-tipo.pdf`
  const match = parsed.name.match(/^([a-z0-9-]+?)-(book|planta.*)$/i);
  const slug = match ? match[1] : parsed.name;
  const kind = parsed.name.toLowerCase().includes('book') ? 'book' : 'planta';
  return {
    slug,
    kind,
    titulo: parsed.name.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    storagePath: `launches/${slug}/docs/${parsed.base}`,
  };
}

async function initStorageBucket({ projectId, bucket, emulator }) {
  ensureEmulatorHost('FIREBASE_STORAGE_EMULATOR_HOST', '127.0.0.1:9199', emulator);

  ensureFirebaseApp({
    projectId,
    storageBucket: bucket,
    useEmulator: Boolean(process.env.FIREBASE_STORAGE_EMULATOR_HOST),
  });

  const storageBucket = getStorage().bucket(bucket);

  if (!process.env.FIREBASE_STORAGE_EMULATOR_HOST) {
    try {
      const [metadata] = await storageBucket.getMetadata();
      const location = String(metadata.location || '').toLowerCase();
      if (FREE_TIER_REGIONS.has(location)) {
        console.log(`[storage] Bucket "${bucket}" verified in free-tier region: ${location}`);
      } else {
        console.warn(
          `[storage] WARNING: Bucket "${bucket}" is in "${location}". Firebase free tier requires us-central1, us-west1, or us-east1.`,
        );
      }
    } catch (err) {
      console.warn(`[storage] Could not inspect bucket metadata before upload: ${err.message}`);
    }
  } else {
    console.log(
      `[storage] Using Storage Emulator at ${process.env.FIREBASE_STORAGE_EMULATOR_HOST}`,
    );
  }

  return storageBucket;
}

async function processWebpImage({
  filePath,
  storagePath,
  localPath,
  writeLocalPath,
  args,
  context,
}) {
  const { bucket, emulatorHost, storageBucket } = context;
  const converted = await convertToWebp(filePath, args.quality, args.maxWidth);
  const cachePath = path.join(CACHE_DIR, storagePath);
  await mkdir(path.dirname(cachePath), { recursive: true });
  await writeFile(cachePath, converted.buffer);

  if (args.writeLocal && writeLocalPath && path.extname(filePath).toLowerCase() !== '.webp') {
    await writeFile(writeLocalPath, converted.buffer);
  }

  if (storageBucket) {
    await storageBucket.file(storagePath).save(converted.buffer, {
      resumable: false,
      contentType: 'image/webp',
      metadata: {
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });
  }

  const publicUrl = buildPublicUrl({
    bucket,
    storagePath,
    emulatorHost,
    useGcsUrl: args.gcsUrl,
  });

  console.log(
    `[webp] ${path.relative(ROOT_DIR, filePath)} -> ${storagePath} (${formatBytes(converted.originalBytes)} -> ${formatBytes(converted.webpBytes)}, ${converted.width}x${converted.height})`,
  );

  return {
    ...(localPath ? { localPath } : {}),
    storagePath,
    publicUrl,
    width: converted.width,
    height: converted.height,
    originalBytes: converted.originalBytes,
    webpBytes: converted.webpBytes,
  };
}

async function emitOgJpeg({ sourcePath, outputRelPath, label, args, context }) {
  const { bucket, emulatorHost, storageBucket } = context;
  const converted = await convertToOgJpeg(sourcePath, { quality: args.quality });
  const localPath = `/images/og/${outputRelPath}`;
  const publicFilePath = path.join(OG_IMAGES_DIR, outputRelPath);
  const storagePath = `og/${outputRelPath}`;
  const cachePath = path.join(CACHE_DIR, storagePath);

  await mkdir(path.dirname(cachePath), { recursive: true });
  await writeFile(cachePath, converted.buffer);

  if (!args.dryRun) {
    await mkdir(path.dirname(publicFilePath), { recursive: true });
    await writeFile(publicFilePath, converted.buffer);
  }

  if (storageBucket) {
    await storageBucket.file(storagePath).save(converted.buffer, {
      resumable: false,
      contentType: 'image/jpeg',
      metadata: {
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });
  }

  const publicUrl = buildPublicUrl({
    bucket,
    storagePath,
    emulatorHost,
    useGcsUrl: args.gcsUrl,
  });

  console.log(
    `[og:jpg] ${label} (${path.relative(ROOT_DIR, sourcePath)}) -> ${localPath} (${formatBytes(converted.jpegBytes)}, ${converted.width}x${converted.height}, q=${converted.quality})`,
  );

  return {
    localPath,
    storagePath,
    publicUrl,
    width: converted.width,
    height: converted.height,
    jpegBytes: converted.jpegBytes,
  };
}

async function encodeImageWidthVariant(filePath, targetWidth, baseQuality) {
  const maxBytes = COMPACT_VARIANT_MAX_BYTES.get(targetWidth);
  if (!maxBytes) {
    return sharp(filePath)
      .rotate()
      .resize({
        width: targetWidth,
        withoutEnlargement: true,
        fit: 'inside',
      })
      .webp({ quality: baseQuality, effort: 5 })
      .toBuffer({ resolveWithObject: true });
  }

  let currentQuality = Math.min(baseQuality, COMPACT_VARIANT_START_QUALITY_CAP);
  let lastEncoded = null;

  while (currentQuality >= COMPACT_VARIANT_MIN_QUALITY) {
    const encoded = await sharp(filePath)
      .rotate()
      .resize({
        width: targetWidth,
        withoutEnlargement: true,
        fit: 'inside',
      })
      .webp({ quality: currentQuality, effort: 6, smartSubsample: true })
      .toBuffer({ resolveWithObject: true });

    lastEncoded = encoded;
    if (encoded.data.length <= maxBytes) {
      return encoded;
    }
    currentQuality -= COMPACT_VARIANT_QUALITY_STEP;
  }

  return lastEncoded;
}

async function emitImageWidthVariants({
  filePath,
  sourceWidth,
  localPath,
  storagePath,
  args,
  context,
}) {
  const { storageBucket } = context;
  const generatedWidths = [];

  for (const targetWidth of IMAGE_VARIANT_WIDTHS) {
    if (targetWidth >= sourceWidth) {
      continue;
    }

    const { data, info } = await encodeImageWidthVariant(filePath, targetWidth, args.quality);

    if (info.width >= sourceWidth) {
      continue;
    }

    const variantStoragePath = storagePath.replace(/\.webp$/i, `-${targetWidth}w.webp`);
    const variantCachePath = path.join(CACHE_DIR, variantStoragePath);
    await mkdir(path.dirname(variantCachePath), { recursive: true });
    await writeFile(variantCachePath, data);

    if (!args.dryRun && localPath) {
      const variantLocalPath = localPath.replace(/\.webp$/i, `-${targetWidth}w.webp`);
      const variantPublicPath = path.join(PUBLIC_DIR, variantLocalPath.replace(/^\/+/, ''));
      await mkdir(path.dirname(variantPublicPath), { recursive: true });
      await writeFile(variantPublicPath, data);
    }

    if (storageBucket) {
      await storageBucket.file(variantStoragePath).save(data, {
        resumable: false,
        contentType: 'image/webp',
        metadata: {
          cacheControl: 'public, max-age=31536000, immutable',
        },
      });
    }

    generatedWidths.push(targetWidth);
  }

  return generatedWidths;
}

function renderVariantManifestTs(variantMap) {
  const sortedEntries = Object.entries(variantMap).sort(([a], [b]) => a.localeCompare(b));
  const lines = [
    '// Auto-generated by scripts/optimize-and-upload-media.mjs. Do not edit manually.',
    'export const GENERATED_IMAGE_WIDTH_VARIANTS: Readonly<Record<string, readonly number[]>> = {',
  ];

  for (const [localPath, widths] of sortedEntries) {
    const formattedWidths = widths.join(', ');
    lines.push(`  '${localPath}': [${formattedWidths}],`);
  }

  lines.push('};', '');
  return lines.join('\n');
}

async function processLaunchImages({ args, context, ensureLaunchEntry, manifest, variantMap }) {
  const launchFiles = (await walkFiles(LAUNCH_IMAGES_DIR))
    .filter(
      (f) =>
        IMAGE_EXTENSIONS.has(path.extname(f).toLowerCase()) &&
        !VARIANT_FILENAME_RE.test(path.basename(f)),
    )
    .sort();

  for (const filePath of launchFiles) {
    const { slug, kind, localPath, storagePath } = inferSlugAndTargetForLaunchImage(filePath);
    const record = await processWebpImage({
      filePath,
      storagePath,
      localPath,
      writeLocalPath: filePath.replace(/\.[^.]+$/, '.webp'),
      args,
      context,
    });

    const variantWidths = await emitImageWidthVariants({
      filePath,
      sourceWidth: record.width,
      localPath,
      storagePath,
      args,
      context,
    });
    variantMap[localPath] = variantWidths;
    record.variants = variantWidths;

    const entry = ensureLaunchEntry(slug);
    if (kind === 'cover' && !entry.cover) {
      entry.cover = record;
      manifest.og.launches[slug] = await emitOgJpeg({
        sourcePath: filePath,
        outputRelPath: `lancamentos/${slug}.jpg`,
        label: `launch:${slug}`,
        args,
        context,
      });
    } else if (kind === 'planta') {
      entry.plantas.push(record);
    } else {
      entry.gallery.push(record);
    }
  }
}

async function processNeighborhoodOgImages({ args, context, manifest, variantMap }) {
  const bairros = await loadBairros();
  if (!Array.isArray(bairros)) return;

  for (const bairro of bairros) {
    const slug = String(bairro?.slug || '')
      .trim()
      .toLowerCase();
    const mediaUrl = typeof bairro?.media?.url === 'string' ? bairro.media.url.trim() : '';
    if (!slug || !mediaUrl || /^https?:\/\//i.test(mediaUrl)) {
      continue;
    }
    const normalizedRel = mediaUrl.replace(/^\/+/, '');
    const sourcePath = path.join(PUBLIC_DIR, normalizedRel);
    if (!existsSync(sourcePath)) {
      console.warn(`[og:jpg] Skipping bairro "${slug}": source image not found at ${sourcePath}`);
      continue;
    }

    if (
      mediaUrl.toLowerCase().endsWith('.webp') &&
      !Object.hasOwn(variantMap, mediaUrl) &&
      !VARIANT_FILENAME_RE.test(path.basename(sourcePath))
    ) {
      const metadata = await sharp(sourcePath).rotate().metadata();
      const sourceWidth = metadata.width || 0;
      if (sourceWidth > 0) {
        const storagePath = `bairros/${slug}/${path.basename(sourcePath)}`;
        variantMap[mediaUrl] = await emitImageWidthVariants({
          filePath: sourcePath,
          sourceWidth,
          localPath: mediaUrl,
          storagePath,
          args,
          context,
        });
      }
    }

    manifest.og.bairros[slug] = await emitOgJpeg({
      sourcePath,
      outputRelPath: `bairros/${slug}.jpg`,
      label: `bairro:${slug}`,
      args,
      context,
    });
  }
}

async function processSiteImages({ args, context, manifest }) {
  if (!existsSync(SITE_IMAGES_DIR)) return;

  const entries = await readdir(SITE_IMAGES_DIR, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!IMAGE_EXTENSIONS.has(ext)) continue;

    const filePath = path.join(SITE_IMAGES_DIR, entry.name);
    const parsedName = path.parse(entry.name).name;
    const webpName = `${parsedName}.webp`;
    const storagePath = `site/images/${webpName}`;

    manifest.site[parsedName] = await processWebpImage({
      filePath,
      storagePath,
      writeLocalPath: path.join(SITE_IMAGES_DIR, webpName),
      args,
      context,
    });
  }
}

async function processPdfDocuments({ args, context, ensureLaunchEntry }) {
  const { bucket, emulatorHost, storageBucket } = context;
  let pdfCount = 0;

  for (const docsDir of DOCS_SEARCH_DIRS) {
    const docFiles = (await walkFiles(docsDir)).filter(
      (f) => path.extname(f).toLowerCase() === PDF_EXTENSION,
    );

    for (const filePath of docFiles) {
      pdfCount += 1;
      const { slug, kind, titulo, storagePath } = inferSlugAndTargetForDoc(docsDir, filePath);
      const pdfBuffer = await readFile(filePath);

      if (storageBucket) {
        await storageBucket.file(storagePath).save(pdfBuffer, {
          resumable: false,
          contentType: 'application/pdf',
          metadata: {
            cacheControl: 'public, max-age=86400',
          },
        });
      }

      const publicUrl = buildPublicUrl({
        bucket,
        storagePath,
        emulatorHost,
        useGcsUrl: args.gcsUrl,
      });

      const entry = ensureLaunchEntry(slug);
      if (kind === 'book') {
        entry.bookUrl = publicUrl;
      } else {
        entry.plantasUrls.push({ titulo, url: publicUrl });
      }

      console.log(
        `[pdf]  ${path.relative(ROOT_DIR, filePath)} -> ${storagePath} (${formatBytes(pdfBuffer.length)})`,
      );
    }
  }

  if (pdfCount === 0) {
    console.log(
      '[pdf]  No PDFs found in apps/web-seo/public/docs/ or assets/docs/ (ready for future books/plantas).',
    );
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const { projectId, bucket } = await resolveProjectConfig(args);
  const shouldUpload = !args.dryRun && !args.localOnly;
  const emulatorHost = ensureEmulatorHost(
    'FIREBASE_STORAGE_EMULATOR_HOST',
    '127.0.0.1:9199',
    args.emulator,
  );

  console.log(
    `[media] Mode: ${shouldUpload ? (emulatorHost ? 'UPLOAD (emulator)' : 'UPLOAD (production)') : args.dryRun ? 'DRY-RUN' : 'LOCAL-ONLY'}`,
  );
  console.log(`[media] Project: ${projectId} | Bucket: ${bucket}`);

  let storageBucket = null;
  if (shouldUpload) {
    storageBucket = await initStorageBucket({ projectId, bucket, emulator: args.emulator });
  }

  await mkdir(CACHE_DIR, { recursive: true });

  const manifest = {
    generatedAt: new Date().toISOString(),
    projectId,
    bucket,
    mode: shouldUpload ? (emulatorHost ? 'emulator' : 'production') : 'local',
    launches: {},
    site: {},
    og: {
      default: null,
      launches: {},
      bairros: {},
    },
  };

  const ensureLaunchEntry = (slug) => {
    if (!manifest.launches[slug]) {
      manifest.launches[slug] = {
        cover: null,
        gallery: [],
        plantas: [],
        bookUrl: null,
        plantasUrls: [],
      };
    }
    return manifest.launches[slug];
  };

  const context = { bucket, emulatorHost, storageBucket };
  const variantMap = {};

  // 1. Launch images -> WebP + responsive width variants + 1200x630 JPEG Open Graph covers
  await processLaunchImages({ args, context, ensureLaunchEntry, manifest, variantMap });

  // 1b. Brand default Open Graph JPEG (1200x630)
  if (existsSync(DEFAULT_OG_SOURCE_PATH)) {
    manifest.og.default = await emitOgJpeg({
      sourcePath: DEFAULT_OG_SOURCE_PATH,
      outputRelPath: 'default.jpg',
      label: 'brand:default',
      args,
      context,
    });
  }

  // 1c. Neighborhood Open Graph JPEGs (1200x630) + responsive variants from bairros.data.ts
  await processNeighborhoodOgImages({ args, context, manifest, variantMap });

  // 1d. Emit typed Angular image variant manifest
  if (!args.dryRun) {
    await writeFile(VARIANT_MANIFEST_TS_PATH, renderVariantManifestTs(variantMap), 'utf8');
    console.log(
      `[media] Variant manifest written to ${path.relative(ROOT_DIR, VARIANT_MANIFEST_TS_PATH)} (${Object.keys(variantMap).length} assets)`,
    );
  }

  // 2. Site-level images (direct children of apps/web-seo/public/images) -> WebP
  await processSiteImages({ args, context, manifest });

  // 3. PDFs (books & plantas) -> upload directly as application/pdf
  await processPdfDocuments({ args, context, ensureLaunchEntry });

  await writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`[media] Manifest written to ${path.relative(ROOT_DIR, MANIFEST_PATH)}`);
}

main().catch((err) => {
  console.error('[media] Fatal error:', err);
  process.exit(1);
});
