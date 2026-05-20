// Tool definitions for the Lextiva compliance MCP server.
//
// Each tool returns a JSON-stringified result inside a single `text` content
// block — this is the MCP convention for structured data: the LLM parses it
// back and reasons over the fields. Error cases return `isError: true` with a
// human-readable message.

import {
  REGULATIONS,
  JURISDICTIONS,
  DOCUMENT_TYPES,
  DATA_SUBJECT_RIGHTS,
  MATRIX,
  getRegulation,
  getJurisdiction,
  getDocumentType,
  getDataSubjectRight,
  getMatrixRow,
} from "./data.js";

type TextContent = { type: "text"; text: string };
type ToolResult = { content: TextContent[]; isError?: boolean };

function ok(value: unknown): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(value, null, 2) }] };
}

function err(message: string): ToolResult {
  return {
    content: [{ type: "text", text: message }],
    isError: true,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Regulations
// ─────────────────────────────────────────────────────────────────────────────

export function listRegulations(): ToolResult {
  return ok(
    REGULATIONS.map((r) => ({
      id: r.id,
      short_name: r.short_name,
      name: r.name,
      jurisdiction_id: r.jurisdiction_id,
      effective_date: r.effective_date,
      official_url: r.official_url,
    })),
  );
}

export function getRegulationTool(args: { id: string }): ToolResult {
  const reg = getRegulation(args.id);
  if (!reg) {
    return err(
      `Unknown regulation id: "${args.id}". Use list_regulations to see all valid ids.`,
    );
  }
  return ok(reg);
}

// ─────────────────────────────────────────────────────────────────────────────
// Jurisdictions
// ─────────────────────────────────────────────────────────────────────────────

export function listJurisdictions(): ToolResult {
  return ok(
    JURISDICTIONS.map((j) => ({
      id: j.id,
      name: j.name,
      iso_code: j.iso_code,
      type: j.type,
      regulations: j.regulations,
    })),
  );
}

export function getJurisdictionTool(args: { id: string }): ToolResult {
  const jur = getJurisdiction(args.id);
  if (!jur) {
    return err(
      `Unknown jurisdiction id: "${args.id}". Use list_jurisdictions to see all valid ids.`,
    );
  }
  return ok(jur);
}

// ─────────────────────────────────────────────────────────────────────────────
// Document types
// ─────────────────────────────────────────────────────────────────────────────

export function listDocumentTypes(): ToolResult {
  return ok(
    DOCUMENT_TYPES.map((d) => ({
      id: d.id,
      name: d.name,
      short_description: d.short_description,
      mandatory_under: d.mandatory_under,
    })),
  );
}

export function getDocumentTypeTool(args: { id: string }): ToolResult {
  const doc = getDocumentType(args.id);
  if (!doc) {
    return err(
      `Unknown document type id: "${args.id}". Use list_document_types to see all valid ids.`,
    );
  }
  return ok(doc);
}

// ─────────────────────────────────────────────────────────────────────────────
// Data subject rights
// ─────────────────────────────────────────────────────────────────────────────

export function listDataSubjectRights(): ToolResult {
  return ok(
    DATA_SUBJECT_RIGHTS.map((d) => ({
      id: d.id,
      name: d.name,
      short_description: d.short_description,
      regulations: d.regulations,
    })),
  );
}

export function getDataSubjectRightTool(args: { id: string }): ToolResult {
  const dsr = getDataSubjectRight(args.id);
  if (!dsr) {
    return err(
      `Unknown data subject right id: "${args.id}". Use list_data_subject_rights to see all valid ids.`,
    );
  }
  return ok(dsr);
}

// ─────────────────────────────────────────────────────────────────────────────
// Cross-product matrix
// ─────────────────────────────────────────────────────────────────────────────

export function documentsForRegulation(args: {
  regulation_id: string;
}): ToolResult {
  const reg = getRegulation(args.regulation_id);
  if (!reg) {
    return err(
      `Unknown regulation id: "${args.regulation_id}". Use list_regulations to see all valid ids.`,
    );
  }
  const rows = MATRIX.filter((m) => m.regulation_id === args.regulation_id);
  return ok({
    regulation_id: args.regulation_id,
    regulation_short_name: reg.short_name,
    documents: rows.map((m) => ({
      document_id: m.document_id,
      required: m.required,
      optional: m.optional,
      required_clauses: m.required_clauses,
      notes: m.notes,
    })),
  });
}

export function regulationsForDocument(args: {
  document_id: string;
}): ToolResult {
  const doc = getDocumentType(args.document_id);
  if (!doc) {
    return err(
      `Unknown document type id: "${args.document_id}". Use list_document_types to see all valid ids.`,
    );
  }
  const rows = MATRIX.filter((m) => m.document_id === args.document_id);
  return ok({
    document_id: args.document_id,
    document_name: doc.name,
    regulations: rows.map((m) => {
      const reg = getRegulation(m.regulation_id);
      return {
        regulation_id: m.regulation_id,
        regulation_short_name: reg?.short_name,
        jurisdiction_id: reg?.jurisdiction_id,
        required: m.required,
        optional: m.optional,
        required_clauses: m.required_clauses,
        notes: m.notes,
      };
    }),
  });
}

export function complianceChecklist(args: {
  regulation_id: string;
  document_id: string;
}): ToolResult {
  const row = getMatrixRow(args.regulation_id, args.document_id);
  if (!row) {
    return err(
      `No matrix row for regulation "${args.regulation_id}" × document "${args.document_id}". The pair may not be in scope (e.g., CASL does not regulate Cookie Policy). Use list_regulations and list_document_types to discover valid pairs.`,
    );
  }
  const reg = getRegulation(args.regulation_id);
  const doc = getDocumentType(args.document_id);
  return ok({
    regulation: {
      id: row.regulation_id,
      short_name: reg?.short_name,
      official_url: reg?.official_url,
    },
    document: {
      id: row.document_id,
      name: doc?.name,
    },
    required: row.required,
    optional: row.optional,
    required_clauses: row.required_clauses,
    notes: row.notes,
    sources: row.sources ?? (reg ? [reg.official_url] : []),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Convenience: jurisdiction → list of regulations + their required documents
// ─────────────────────────────────────────────────────────────────────────────

export function applicableRegulations(args: {
  jurisdiction_id: string;
}): ToolResult {
  const jur = getJurisdiction(args.jurisdiction_id);
  if (!jur) {
    return err(
      `Unknown jurisdiction id: "${args.jurisdiction_id}". Use list_jurisdictions to see all valid ids.`,
    );
  }
  const regs = jur.regulations.map((rid) => {
    const reg = getRegulation(rid);
    const matrixRows = MATRIX.filter((m) => m.regulation_id === rid);
    return {
      regulation_id: rid,
      short_name: reg?.short_name,
      name: reg?.name,
      effective_date: reg?.effective_date,
      data_subject_rights: reg?.data_subject_rights,
      required_documents: matrixRows
        .filter((m) => m.required)
        .map((m) => m.document_id),
      optional_documents: matrixRows
        .filter((m) => m.optional)
        .map((m) => m.document_id),
    };
  });
  return ok({
    jurisdiction_id: args.jurisdiction_id,
    jurisdiction_name: jur.name,
    iso_code: jur.iso_code,
    regulations: regs,
  });
}
