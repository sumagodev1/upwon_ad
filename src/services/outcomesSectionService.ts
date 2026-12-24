// src/services/outcomesSectionService.ts

import { request, requestPaginated, type PaginationMeta } from '../lib/http';
import type {
  ContentStatus,
  CreateOutcomeEntryInput,
  OutcomeCaseStudy,
  OutcomeEntry,
  UpdateOutcomeEntryInput,
} from '../types/homePage';

/**
 * The home page "Real Outcomes · Real Businesses" section, backed by the real API.
 *
 * Deliberately the same surface as the other section services: a list of
 * entries with the same lifecycle reads the same way.
 */

const BASE = '/home-page/outcomes-section';

export interface ListOutcomeEntriesParams {
  status?: ContentStatus;
  /** Matched server-side against the client, location, category, result line and quote. */
  search?: string;
  page?: number;
  limit?: number;
}

export const list = async ({
  status,
  search,
  page = 1,
  limit = 10,
}: ListOutcomeEntriesParams = {}): Promise<{ rows: OutcomeEntry[]; meta: PaginationMeta }> =>
  requestPaginated<OutcomeEntry>(BASE, {
    query: {
      status,
      // Trimmed to empty means "no search"; buildUrl drops empty values.
      search: search?.trim() || undefined,
      page,
      limit,
      sortBy: 'displayOrder',
      sortOrder: 'asc',
    },
  });

/** The case studies a card can be connected to, in the Clients page's order. */
export const listCaseStudies = async (): Promise<OutcomeCaseStudy[]> =>
  request<OutcomeCaseStudy[]>(`${BASE}/case-studies`);

export const getById = async (id: string): Promise<OutcomeEntry> =>
  request<OutcomeEntry>(`${BASE}/${id}`);

export const create = async (input: CreateOutcomeEntryInput): Promise<OutcomeEntry> =>
  request<OutcomeEntry>(BASE, { method: 'POST', body: input });

export const update = async (id: string, input: UpdateOutcomeEntryInput): Promise<OutcomeEntry> =>
  request<OutcomeEntry>(`${BASE}/${id}`, { method: 'PUT', body: input });

export const setStatus = async (id: string, status: ContentStatus): Promise<OutcomeEntry> =>
  request<OutcomeEntry>(`${BASE}/${id}/status`, { method: 'PUT', body: { status } });

export const reorder = async (ids: string[]): Promise<OutcomeEntry[]> =>
  request<OutcomeEntry[]>(`${BASE}/reorder`, { method: 'PUT', body: { ids } });

export const remove = async (id: string): Promise<void> =>
  request<void>(`${BASE}/${id}`, { method: 'DELETE' });
