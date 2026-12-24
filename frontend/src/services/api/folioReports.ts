import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];
export type WrittenReport = S['WrittenReportOut'];
export type WrittenReports = S['WrittenReportsOut'];
export type ReportNumber = S['ReportNumberOut'];
export type ReportNumbers = S['ReportNumbersOut'];

export const writtenReportKeys = {
  // Under the submissions prefix: approving one publishes it.
  project: (key: string) => ['folio', 'submissions', 'reports', key] as const,
  ticket: (key: string) => ['folio', 'submissions', 'reports', 'ticket', key] as const,
  // Under the tickets prefix: any ticket change counts them again.
  numbers: (key: string, days: number) => ['tickets', 'report-numbers', key, days] as const,
};

/** The reports of a project or about a ticket (RAD-192), and what writing another one costs. */
export async function fetchWrittenReports(of: {
  project?: string;
  ticket?: string;
}): Promise<WrittenReports> {
  return unwrap(await api.GET('/api/v1/folio/reports', { params: { query: of } }));
}

/** What Radicle can count about a project in some days: what a report may say. */
export async function fetchReportNumbers(
  key: string,
  from: string,
  to: string,
): Promise<ReportNumbers> {
  return unwrap(
    await api.GET('/api/v1/projects/{key}/report-numbers', {
      params: { path: { key }, query: { from, to } },
    }),
  );
}
