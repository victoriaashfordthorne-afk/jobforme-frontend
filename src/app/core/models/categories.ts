import { JobCategory } from './api.models';

export interface CategoryMeta {
  code: JobCategory;
  /** URL-friendly identifier, also the image file name */
  slug: string;
  icon: string;
  image: string;
}

/** The 12 job categories supported by the backend (enum JobCategory), in the requirements' order. */
export const CATEGORIES: readonly CategoryMeta[] = [
  { code: 'CLEANING', slug: 'cleaning', icon: 'sparkles' },
  { code: 'PLUMBING', slug: 'plumbing', icon: 'droplet' },
  { code: 'ELECTRICITY', slug: 'electricity', icon: 'zap' },
  { code: 'PAINTING', slug: 'painting', icon: 'paint-roller' },
  { code: 'MASONRY', slug: 'masonry', icon: 'brick-wall' },
  { code: 'DELIVERY', slug: 'delivery', icon: 'package' },
  { code: 'BABYSITTING', slug: 'babysitting', icon: 'baby' },
  { code: 'GARDENING', slug: 'gardening', icon: 'sprout' },
  { code: 'MECHANICS', slug: 'mechanics', icon: 'car' },
  { code: 'IT_SERVICES', slug: 'it-services', icon: 'monitor' },
  { code: 'SEWING', slug: 'sewing', icon: 'scissors' },
  { code: 'OTHER', slug: 'other', icon: 'grid' },
].map((c) => ({ ...c, code: c.code as JobCategory, image: `/images/categories/${c.slug}.jpg` }));

const BY_CODE = new Map(CATEGORIES.map((c) => [c.code, c]));

export function categoryMeta(code: JobCategory): CategoryMeta {
  return BY_CODE.get(code) ?? BY_CODE.get('OTHER')!;
}

/** The job's own photo if it has one, otherwise the category's default photo. */
export function jobImage(job: { photoUrls?: string[] | null; category: JobCategory }): string {
  return job.photoUrls?.[0] || categoryMeta(job.category).image;
}

/** Neighbourhoods offered in location pickers. Prototype list, to be replaced by Mbemnova's reference list. */
export const NEIGHBOURHOODS: readonly string[] = [
  'Akwa', 'Bonapriso', 'Bonamoussadi', 'Bonabéri', 'Deido', 'Kotto', 'Logpom', 'Makepe', 'PK14',
  'Bastos', 'Biyem-Assi', 'Essos', 'Mvog-Mbi', 'Ngoa-Ekelle', 'Omnisport',
];
