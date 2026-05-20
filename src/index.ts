#!/usr/bin/env node
// Lextiva Compliance MCP Server
//
// Stdio MCP server exposing the Lextiva compliance reference dataset:
// 18 privacy + AI regulations × 21 jurisdictions × 7 document types ×
// 8 data-subject rights × 27 matrix rows. Lets any MCP-aware AI agent
// (Claude Desktop, Cursor, Cody, Continue, custom in-house clients) answer
// compliance questions with verifiable, primary-sourced data.
//
// Source dataset: https://github.com/arturayupov/compliance-matrix (MIT)
// Maintained by Lextiva: https://lextiva.com

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import {
  REGULATIONS,
  JURISDICTIONS,
  DOCUMENT_TYPES,
  DATA_SUBJECT_RIGHTS,
  MATRIX,
} from "./data.js";

import {
  listRegulations,
  getRegulationTool,
  listJurisdictions,
  getJurisdictionTool,
  listDocumentTypes,
  getDocumentTypeTool,
  listDataSubjectRights,
  getDataSubjectRightTool,
  documentsForRegulation,
  regulationsForDocument,
  complianceChecklist,
  applicableRegulations,
} from "./tools.js";

const server = new McpServer({
  name: "lextiva-compliance",
  version: "1.0.0",
});

// ─────────────────────────────────────────────────────────────────────────────
// Tools — read-only queries over the compliance dataset
// ─────────────────────────────────────────────────────────────────────────────

server.tool(
  "list_regulations",
  `Returns the list of all privacy and AI regulations covered, with short_name, full name, jurisdiction, effective_date, and official_url for each. Currently ${REGULATIONS.length} regulations across EU, UK, US (federal + 10 states), and Canada. Use this first when the user asks about coverage or when you need to look up a regulation ID for follow-up calls.`,
  {},
  async () => listRegulations(),
);

server.tool(
  "get_regulation",
  "Returns the full record for a single regulation including key_articles, scope, applicable_to, data_subject_rights granted, supervisory authority, and primary-source URL. Pass the short id like 'gdpr', 'ccpa_cpra', 'eu_ai_act', 'vcdpa'.",
  { id: z.string().describe("Regulation id (e.g. 'gdpr', 'ccpa_cpra')") },
  async ({ id }) => getRegulationTool({ id }),
);

server.tool(
  "list_jurisdictions",
  `Returns the list of all jurisdictions tracked: countries, supranational unions, and US states. Currently ${JURISDICTIONS.length} jurisdictions. Each carries ISO code, type (country/us_state/supranational), and the regulation IDs that apply there.`,
  {},
  async () => listJurisdictions(),
);

server.tool(
  "get_jurisdiction",
  "Returns the full record for a single jurisdiction including the list of regulations that apply there and population context. Pass ids like 'eu', 'uk', 'us', 'us_ca', 'us_va', 'ca'.",
  { id: z.string().describe("Jurisdiction id (e.g. 'us_ca', 'eu')") },
  async ({ id }) => getJurisdictionTool({ id }),
);

server.tool(
  "list_document_types",
  `Returns the list of the ${DOCUMENT_TYPES.length} compliance documents tracked: privacy_policy, terms_of_service, cookie_policy, gdpr_notice, ccpa_notice, ai_use_policy, dpa. Each carries audience, mandatory_under (which regulations require it), and typical_sections.`,
  {},
  async () => listDocumentTypes(),
);

server.tool(
  "get_document_type",
  "Returns the full record for a single document type — typical sections, audience, and which regulations mandate it. Pass ids like 'privacy_policy', 'dpa', 'ai_use_policy'.",
  {
    id: z
      .string()
      .describe("Document type id (e.g. 'privacy_policy', 'dpa')"),
  },
  async ({ id }) => getDocumentTypeTool({ id }),
);

server.tool(
  "list_data_subject_rights",
  `Returns the list of the ${DATA_SUBJECT_RIGHTS.length} canonical data-subject rights and the regulations that grant each: access, rectification, erasure, portability, restriction, objection, opt_out_sale_or_sharing, automated_decision_making.`,
  {},
  async () => listDataSubjectRights(),
);

server.tool(
  "get_data_subject_right",
  "Returns the full record for a single data subject right. Pass ids like 'erasure', 'portability', 'opt_out_sale_or_sharing'.",
  {
    id: z
      .string()
      .describe("Data subject right id (e.g. 'erasure', 'portability')"),
  },
  async ({ id }) => getDataSubjectRightTool({ id }),
);

server.tool(
  "documents_for_regulation",
  "Given a regulation id, returns every document type that regulation requires (or optionally permits), with the required clauses for each. Use this when a user asks 'what documents do I need for X?'.",
  {
    regulation_id: z
      .string()
      .describe("Regulation id (e.g. 'gdpr', 'ccpa_cpra')"),
  },
  async ({ regulation_id }) => documentsForRegulation({ regulation_id }),
);

server.tool(
  "regulations_for_document",
  "Given a document type id, returns every regulation that mandates or permits that document, with required clauses for each. Use this when a user asks 'which laws require a Privacy Policy / DPA / Cookie Policy?'.",
  {
    document_id: z
      .string()
      .describe("Document type id (e.g. 'privacy_policy', 'dpa')"),
  },
  async ({ document_id }) => regulationsForDocument({ document_id }),
);

server.tool(
  "compliance_checklist",
  "Returns the specific required-clauses checklist for a (regulation, document_type) pair, plus primary-source URLs and contextual notes. Most useful tool for 'what do I need in my Privacy Policy under GDPR?' style queries.",
  {
    regulation_id: z.string().describe("Regulation id (e.g. 'gdpr')"),
    document_id: z.string().describe("Document type id (e.g. 'privacy_policy')"),
  },
  async ({ regulation_id, document_id }) =>
    complianceChecklist({ regulation_id, document_id }),
);

server.tool(
  "applicable_regulations",
  "Given a jurisdiction id, returns every regulation that applies there, plus the required and optional documents for each. Use this when a user asks 'I serve customers in California — what privacy laws apply?'.",
  {
    jurisdiction_id: z
      .string()
      .describe("Jurisdiction id (e.g. 'us_ca', 'eu')"),
  },
  async ({ jurisdiction_id }) => applicableRegulations({ jurisdiction_id }),
);

// ─────────────────────────────────────────────────────────────────────────────
// Resources — let clients read the raw dataset directly (useful for grounding
// or downstream tooling that doesn't want to call N tools).
// ─────────────────────────────────────────────────────────────────────────────

server.resource(
  "regulations",
  "lextiva://regulations",
  { mimeType: "application/json" },
  async () => ({
    contents: [
      {
        uri: "lextiva://regulations",
        mimeType: "application/json",
        text: JSON.stringify(REGULATIONS, null, 2),
      },
    ],
  }),
);

server.resource(
  "jurisdictions",
  "lextiva://jurisdictions",
  { mimeType: "application/json" },
  async () => ({
    contents: [
      {
        uri: "lextiva://jurisdictions",
        mimeType: "application/json",
        text: JSON.stringify(JURISDICTIONS, null, 2),
      },
    ],
  }),
);

server.resource(
  "document_types",
  "lextiva://document_types",
  { mimeType: "application/json" },
  async () => ({
    contents: [
      {
        uri: "lextiva://document_types",
        mimeType: "application/json",
        text: JSON.stringify(DOCUMENT_TYPES, null, 2),
      },
    ],
  }),
);

server.resource(
  "data_subject_rights",
  "lextiva://data_subject_rights",
  { mimeType: "application/json" },
  async () => ({
    contents: [
      {
        uri: "lextiva://data_subject_rights",
        mimeType: "application/json",
        text: JSON.stringify(DATA_SUBJECT_RIGHTS, null, 2),
      },
    ],
  }),
);

server.resource(
  "matrix",
  "lextiva://matrix",
  { mimeType: "application/json" },
  async () => ({
    contents: [
      {
        uri: "lextiva://matrix",
        mimeType: "application/json",
        text: JSON.stringify(MATRIX, null, 2),
      },
    ],
  }),
);

// ─────────────────────────────────────────────────────────────────────────────
// Wire up stdio transport and start listening.
// ─────────────────────────────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);

// MCP clients (Claude Desktop, Cursor, etc.) drive the lifecycle — they
// spawn this process when needed and SIGTERM it when done. We don't print
// anything here so as not to corrupt the JSON-RPC stream on stdout.
