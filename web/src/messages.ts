import type { Replaced } from './replace.ts';

export type ToWorker = { type: 'load'; baseUrl: string } | { type: 'replace'; id: number; text: string; bare: boolean };

export type FromWorker =
  | { type: 'status'; text: string; progress?: number }
  | { type: 'ready'; count: number; memory: number; offline: boolean }
  | { type: 'error'; text: string }
  | ({ type: 'replaced'; id: number } & Replaced);
