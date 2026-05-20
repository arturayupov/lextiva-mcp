#!/usr/bin/env node
// Smoke test: spawn the MCP server, send initialize + tools/list +
// tools/call (list_regulations + compliance_checklist + applicable_regulations) +
// resources/list, assert sane responses.

import { spawn } from "node:child_process";

const child = spawn("node", ["dist/index.js"], {
  stdio: ["pipe", "pipe", "inherit"],
});

let buf = "";
const responses = [];
child.stdout.on("data", (chunk) => {
  buf += chunk.toString();
  let idx;
  while ((idx = buf.indexOf("\n")) !== -1) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (line) {
      try {
        responses.push(JSON.parse(line));
      } catch (e) {
        console.error("non-JSON line on stdout:", line);
      }
    }
  }
});

function send(req) {
  child.stdin.write(JSON.stringify(req) + "\n");
}

function waitFor(id, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    (function tick() {
      const r = responses.find((x) => x.id === id);
      if (r) return resolve(r);
      if (Date.now() - start > timeoutMs)
        return reject(new Error(`timeout waiting for response id=${id}`));
      setTimeout(tick, 50);
    })();
  });
}

let exitCode = 0;
try {
  send({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "smoke", version: "1.0.0" },
    },
  });
  const init = await waitFor(1);
  console.log(
    `OK initialize: server=${init.result.serverInfo.name}@${init.result.serverInfo.version}`,
  );

  send({ jsonrpc: "2.0", method: "notifications/initialized", params: {} });

  send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  const tools = await waitFor(2);
  console.log(
    `OK tools/list: ${tools.result.tools.length} tools - ${tools.result.tools.map((t) => t.name).join(", ")}`,
  );

  send({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: { name: "list_regulations", arguments: {} },
  });
  const result = await waitFor(3);
  const items = JSON.parse(result.result.content[0].text);
  console.log(
    `OK list_regulations: ${items.length} regulations - sample: ${items.slice(0, 3).map((r) => r.short_name).join(", ")}`,
  );

  send({
    jsonrpc: "2.0",
    id: 4,
    method: "tools/call",
    params: {
      name: "compliance_checklist",
      arguments: { regulation_id: "gdpr", document_id: "privacy_policy" },
    },
  });
  const check = await waitFor(4);
  const checkObj = JSON.parse(check.result.content[0].text);
  console.log(
    `OK compliance_checklist(gdpr,privacy_policy): ${checkObj.required_clauses.length} required clauses, source=${checkObj.sources?.[0]}`,
  );

  send({
    jsonrpc: "2.0",
    id: 5,
    method: "tools/call",
    params: {
      name: "applicable_regulations",
      arguments: { jurisdiction_id: "us_ca" },
    },
  });
  const ca = await waitFor(5);
  const caObj = JSON.parse(ca.result.content[0].text);
  console.log(
    `OK applicable_regulations(us_ca): ${caObj.regulations.length} regs - ${caObj.regulations.map((r) => r.short_name).join(", ")}`,
  );

  send({ jsonrpc: "2.0", id: 6, method: "resources/list" });
  const res = await waitFor(6);
  console.log(`OK resources/list: ${res.result.resources.length} resources`);

  // Error path: unknown id should return isError=true
  send({
    jsonrpc: "2.0",
    id: 7,
    method: "tools/call",
    params: { name: "get_regulation", arguments: { id: "not_a_real_id" } },
  });
  const errResp = await waitFor(7);
  if (errResp.result.isError) {
    console.log(`OK error path: unknown id returns isError`);
  } else {
    throw new Error("expected isError on unknown id");
  }

  console.log("\nALL SMOKE TESTS PASSED");
} catch (e) {
  console.error("FAIL:", e.message);
  exitCode = 1;
} finally {
  child.kill();
  process.exit(exitCode);
}
