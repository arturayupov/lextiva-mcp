// Bundled dataset loader.
//
// The data lives in ../data/*.json (mirrored from the compliance-matrix repo,
// pinned at build time so the MCP server is self-contained — no runtime
// network calls, no version drift between the data we ship and the data we
// query). Re-publish the package to update.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
// In dev (`tsx src/index.ts`), data sits one level up from src.
// In production (`dist/index.js`), data sits one level up from dist.
// Either way: ../data resolves correctly.
const dataDir = join(here, "..", "data");

function loadJson<T>(filename: string): T {
  const full = join(dataDir, filename);
  return JSON.parse(readFileSync(full, "utf8")) as T;
}

export interface KeyArticle {
  article: string;
  title: string;
  doc_implications?: string[];
}

export interface Regulation {
  id: string;
  name: string;
  short_name: string;
  jurisdiction_id: string;
  effective_date: string;
  scope: string;
  official_url: string;
  applicable_to: string[];
  key_articles: KeyArticle[];
  data_subject_rights: string[];
  supervisory_authority?: string;
  notes?: string;
}

export interface Jurisdiction {
  id: string;
  name: string;
  iso_code: string;
  type: string;
  regulations: string[];
  population_millions?: number;
  notes?: string;
}

export interface DocumentType {
  id: string;
  name: string;
  short_description: string;
  audience: string;
  mandatory_under: string[];
  typical_sections: string[];
  format_conventions?: string[];
  notes?: string;
}

export interface DataSubjectRight {
  id: string;
  name: string;
  short_description: string;
  regulations: string[];
  typical_fulfilment_window_days?: number;
  notes?: string;
}

export interface MatrixRow {
  regulation_id: string;
  document_id: string;
  required: boolean;
  optional: boolean;
  required_clauses: string[];
  notes?: string;
  sources?: string[];
}

export const REGULATIONS = loadJson<Regulation[]>("regulations.json");
export const JURISDICTIONS = loadJson<Jurisdiction[]>("jurisdictions.json");
export const DOCUMENT_TYPES = loadJson<DocumentType[]>("document_types.json");
export const DATA_SUBJECT_RIGHTS = loadJson<DataSubjectRight[]>(
  "data_subject_rights.json",
);
export const MATRIX = loadJson<MatrixRow[]>("matrix.json");

// Lookup helpers — used by both tool implementations and the tests.
export function getRegulation(id: string): Regulation | undefined {
  return REGULATIONS.find((r) => r.id === id);
}

export function getJurisdiction(id: string): Jurisdiction | undefined {
  return JURISDICTIONS.find((j) => j.id === id);
}

export function getDocumentType(id: string): DocumentType | undefined {
  return DOCUMENT_TYPES.find((d) => d.id === id);
}

export function getDataSubjectRight(id: string): DataSubjectRight | undefined {
  return DATA_SUBJECT_RIGHTS.find((d) => d.id === id);
}

export function getMatrixRow(
  regulationId: string,
  documentId: string,
): MatrixRow | undefined {
  return MATRIX.find(
    (m) => m.regulation_id === regulationId && m.document_id === documentId,
  );
}
