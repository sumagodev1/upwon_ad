// src/services/videoPopupService.ts

import { request } from '../lib/http';
import type { UpsertVideoPopupInput, VideoPopup } from '../types/homePage';

/** The website's first-visit video popup: one record, so a read and a save. */
const BASE = '/home-page/video-popup';

/** Null when the popup has never been saved - a normal first-run state. */
export const get = async (): Promise<VideoPopup | null> => request<VideoPopup | null>(BASE);

export const save = async (input: UpsertVideoPopupInput): Promise<VideoPopup> =>
  request<VideoPopup>(BASE, { method: 'PUT', body: input });
