// src/services/productMediaService.ts

import { request } from '../lib/http';
import type { ContentStatus } from '../types/homePage';
import type {
  ProductMediaItem,
  ProductMediaItemInput,
  ProductMediaKey,
  ProductMediaKind,
  ProductMediaOverview,
  ProductMediaSectionInput,
} from '../types/productMedia';

/** The videos or the images of one product page. */
export const productMedia = (product: ProductMediaKey, kind: ProductMediaKind) => {
  const base = `/product-media/${product}/${kind}`;
  return {
    get: () => request<ProductMediaOverview>(base),
    saveSection: (body: ProductMediaSectionInput) =>
      request<ProductMediaOverview>(base, { method: 'PUT', body }),
    setVisible: (enabled: boolean) =>
      request<ProductMediaOverview>(`${base}/visibility`, { method: 'PUT', body: { enabled } }),

    getItem: (id: string) => request<ProductMediaItem>(`${base}/items/${id}`),
    createItem: (body: ProductMediaItemInput) =>
      request<ProductMediaItem>(`${base}/items`, { method: 'POST', body }),
    updateItem: (id: string, body: ProductMediaItemInput) =>
      request<ProductMediaItem>(`${base}/items/${id}`, { method: 'PUT', body }),
    setItemStatus: (id: string, status: ContentStatus) =>
      request<ProductMediaItem>(`${base}/items/${id}/status`, { method: 'PUT', body: { status } }),
    /** Takes every id in its new order. */
    reorder: (ids: string[]) =>
      request<ProductMediaOverview>(`${base}/items/reorder`, { method: 'PUT', body: { ids } }),
    removeItem: (id: string) => request<void>(`${base}/items/${id}`, { method: 'DELETE' }),
  };
};
