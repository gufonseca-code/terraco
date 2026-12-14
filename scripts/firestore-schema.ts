// Reference document for the Firestore schema, not imported by the application.
/**
 * Canonical Firestore data model & Storage path contract for Terraço Platform.
 *
 * Keep synchronized with:
 * - `firestore.rules` (security validation)
 * - `apps/web-seo/src/app/core/lancamentos.data.ts` (Angular SSR launch catalog)
 * - `apps/web-seo/src/app/core/bairros.data.ts` (Angular SSR neighborhood guides)
 * - `scripts/migrate-launches-to-firestore.mjs` (seed/migration pipeline)
 */

import type {
  BairroFaqItem,
  BairroGuide,
  BairroMedia,
} from '../apps/web-seo/src/app/core/bairros.data';
import type {
  Lancamento,
  LaunchDocItem,
  LaunchMediaItem,
} from '../apps/web-seo/src/app/core/lancamentos.data';

export type {
  BairroFaqItem,
  BairroGuide,
  BairroMedia,
  Lancamento,
  LaunchDocItem,
  LaunchMediaItem,
};

export const FIRESTORE_COLLECTIONS = {
  LAUNCHES: 'launches',
  BAIRROS: 'bairros',
  LEADS: 'leads',
} as const;

export const FREE_TIER_STORAGE_REGIONS = [
  'us-central1',
  'us-west1',
  'us-east1',
] as const;

/**
 * Stored at `launches/{slug}` (document ID === `slug`).
 * Contains ONLY texts, numeric/boolean metadata, and public HTTPS/relative URLs.
 * Never store base64 data URIs or binary blobs in Firestore.
 */
export interface LaunchDocument extends Omit<Lancamento, 'published' | 'order' | 'updatedAt'> {
  published: boolean;
  order: number;
  updatedAt?: unknown;
}

export interface BairroDocument extends Omit<BairroGuide, 'updatedAt'> {
  updatedAt?: unknown;
}

/**
 * Stored at `leads/{leadId}` (auto-generated ID).
 * Write-only from public clients (`allow create` with strict validation;
 * `allow read, update, delete: if false`).
 */
export interface LeadCreatePayload {
  name: string;
  email: string;
  phone: string;
  launchSlug: string;
  message?: string;
  source?: string;
  createdAt: unknown;
}

export const LEAD_ALLOWED_FIELDS = [
  'name',
  'email',
  'phone',
  'launchSlug',
  'message',
  'source',
  'createdAt',
] as const;

export const LEAD_REQUIRED_FIELDS = [
  'name',
  'email',
  'phone',
  'launchSlug',
  'createdAt',
] as const;

export function buildStorageLaunchImagePath(slug: string, filename: string): string {
  return `launches/${slug}/images/${filename}`;
}

export function buildStorageLaunchDocPath(slug: string, filename: string): string {
  return `launches/${slug}/docs/${filename}`;
}

export function buildStorageSiteImagePath(filename: string): string {
  return `site/images/${filename}`;
}
