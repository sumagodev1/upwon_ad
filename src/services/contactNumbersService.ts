// src/services/contactNumbersService.ts

import { request } from '../lib/http';
import type { ContactNumbers, ContactNumbersInput } from '../types/contactNumbers';

/** One record, so a read and a save. */
const BASE = '/social-media-links/contact-numbers';

export const get = async (): Promise<ContactNumbers | null> =>
  request<ContactNumbers | null>(BASE);

export const save = async (input: ContactNumbersInput): Promise<ContactNumbers> =>
  request<ContactNumbers>(BASE, { method: 'PUT', body: input });
