import type { ContentStatus } from './homePage';

/** The product pages, by their address on the website. */
export type ProductMediaKey = 'erp' | 'sfa-dms' | 'fms' | 'pos' | 'hrms' | 'wms' | 'vendor-portal';

/** The path segment each section is served under. */
export type ProductMediaKind = 'videos' | 'images';

export interface ProductMediaSection {
  /** False hides the section from the page; everything in it is kept. */
  enabled: boolean;
  eyebrow: string | null;
  heading: string;
  subtext: string | null;
}

export type ProductMediaSectionInput = Omit<ProductMediaSection, 'enabled'>;

export interface ProductMediaItemInput {
  title: string;
  caption: string | null;
  mediaUrl: string | null;
  mediaFileId: string | null;
  /** Videos only: an optional cover image. */
  posterUrl: string | null;
  posterFileId: string | null;
  status: ContentStatus;
}

export interface ProductMediaItem extends ProductMediaItemInput {
  id: string;
  displayOrder: number;
  /** The URL to load, whichever source it came from. */
  media: string | null;
  poster: string | null;
  updatedAt: string;
}

export interface ProductMediaOverview {
  section: ProductMediaSection;
  items: ProductMediaItem[];
  maxItems: number;
}
