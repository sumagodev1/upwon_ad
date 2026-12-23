import { contentUrlError } from '../../../lib/contentUrl';
import type { ImageSpec } from '../../../lib/heroImageSpec';
import type { ProductMediaKey, ProductMediaKind } from '../../../types/productMedia';

/** Every product page that has the two sections, and where its admin lives. */
export const PRODUCT_MEDIA_PAGES: ReadonlyArray<{
  product: ProductMediaKey;
  label: string;
  base: string;
}> = [
  { product: 'erp', label: 'ERP', base: '/cms/products/erp' },
  { product: 'sfa-dms', label: 'SFA & DMS', base: '/cms/products/sfa-dms' },
  { product: 'fms', label: 'FMS', base: '/cms/products/fms' },
  { product: 'pos', label: 'POS', base: '/cms/products/pos' },
  { product: 'hrms', label: 'HREasy', base: '/cms/products/hreasy' },
  { product: 'wms', label: 'WMS', base: '/cms/products/wms' },
  { product: 'vendor-portal', label: 'Vendor Portal', base: '/cms/products/vendor-portal' },
];

/** The tab each section lives under on a product's screen. */
export const MEDIA_TAB: Record<ProductMediaKind, string> = {
  videos: 'video-gallery',
  images: 'image-gallery',
};

/** The two entries every product page layout adds to its tab strip. */
export const PRODUCT_MEDIA_TABS = [
  { id: 'video-gallery', label: 'Video Gallery' },
  { id: 'image-gallery', label: 'Image Gallery' },
] as const;

export const mediaListPath = (product: ProductMediaKey, kind: ProductMediaKind): string =>
  `${PRODUCT_MEDIA_PAGES.find((p) => p.product === product)!.base}/${MEDIA_TAB[kind]}`;

export const productLabel = (product: ProductMediaKey): string =>
  PRODUCT_MEDIA_PAGES.find((p) => p.product === product)!.label;

/** The upload tags that let the website load these files. */
export const ENTITY_TYPE = {
  videos: 'product_media_video',
  images: 'product_media_image',
  poster: 'product_media_poster',
} as const;

/** Any shape: the gallery crops its tiles and opens the whole picture. */
export const GALLERY_IMAGE_SPEC: ImageSpec = {
  label: 'Image',
  width: 600,
  height: 400,
  ratioTolerance: null,
  hint: 'At least 600 × 400 px. Wide pictures around 1200 × 800 px look best.',
};

export const POSTER_SPEC: ImageSpec = {
  label: 'Cover image',
  width: 640,
  height: 360,
  ratioTolerance: null,
  hint: 'At least 640 × 360 px. 1280 × 720 px looks best.',
};

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtube-nocookie.com',
]);

/** The video id in a YouTube watch, share, shorts or embed link, if it is one. */
export function youtubeId(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) return null;
  const [first, second] = url.pathname.split('/').filter(Boolean);
  const id =
    host === 'youtu.be'
      ? first
      : first === 'watch'
        ? url.searchParams.get('v')
        : ['embed', 'shorts', 'live'].includes(first ?? '')
          ? second
          : null;
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

export const LINK_MAX = 1000;

/** @returns null when the link is one the website can play. */
export function videoLinkError(raw: string): string | null {
  const value = raw.trim();
  if (!value) return 'Paste a video link, or switch to an upload.';
  if (value.length > LINK_MAX) return `The link must be ${LINK_MAX} characters or fewer.`;
  const unsafe = contentUrlError(value);
  if (unsafe) return unsafe;
  const path = new URL(value, 'https://site.invalid').pathname;
  return youtubeId(value) || /\.(mp4|webm)$/i.test(path)
    ? null
    : 'Use a YouTube video link, or a link to an .mp4 or .webm file.';
}
