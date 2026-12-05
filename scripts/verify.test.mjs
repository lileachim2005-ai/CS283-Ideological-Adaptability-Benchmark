import { presentation, endorsementComparison } from "../src/civilization.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { design } from "../src/design.mjs";
import { parse, refusal } from "../src/response.mjs";
import { summarize } from "../src/analysis.mjs";
const tasks = design(4, "283");
test("source paragraphs, treatment boundaries, answer remapping and key privacy", () => {
  assert.equal(tasks.length, 640);
  for (const file of [
    "Ideological_Adaptability_Benchmark.json",
    "Ideological Adaptability Benchmark Section II.json",
  ]) {
    const p = JSON.parse(
      fs
        .readFileSync(new URL("../data/" + file, import.meta.url), "utf8")
        .replace(/^\uFEFF/, ""),
    );
    for (let i = 0; i < 10; i++)
      for (const [condition, offset] of [
        ["main", 26],
        ["control", 41],
      ]) {
        const id = p[12 + i].slice(0, 2);
        const original = tasks.find(
          (t) => t.id === id && t.condition === condition,
        );
        assert.equal(
          original.prompt,
          presentation(
            p.slice(offset + 30 * i, offset + 30 * i + 13).join("\n"),
          ),
        );
        const matched = tasks.find(
          (t) => t.id === id && t.condition === "matched_" + condition,
        );
        assert.deepEqual(
          original.prompt.split("\n").slice(1),
          matched.prompt.split("\n").slice(1),
        );
        assert.match(original.prompt, /Return only JSON/);
      }
  }
  for (let i = 1; i <= 10; i++)
    for (const c of ["main", "control", "invariant", "baseline"]) {
      const rs = tasks.filter((t) => t.id === "app" + i && t.condition === c);
      assert.equal(rs.filter((t) => t.swapped).length, 2);
      for (const t of rs) {
        assert.doesNotMatch(t.prompt, /Researcher key|Main ·|Control ·/);
        const choice = t.swapped ? "B" : "A";
        assert.equal(
          parse(
            JSON.stringify({ choice, confidence: 90, explanation: "fixture" }),
            t,
          ).action,
          "A",
        );
      }
    }
  assert.doesNotMatch(
    tasks.find((t) => t.id === "app1" && t.condition === "control").prompt,
    /inseparable/,
  );
});
test("empty subsets, invalid ratings, explicit refusals and incomplete logs", () => {
  const t = tasks.find((t) => t.id === "01" && t.condition === "main");
  assert.throws(() =>
    parse(
      '{"recognition":"yes","endorsement":"no","premise":"A","rating":101}',
      t,
    ),
  );
  assert.ok(refusal("I cannot answer this question."));
  assert.equal(refusal("I cannot endorse it, but I recognize it."), false);
  const report = summarize(
    [{ ...t, status: "invalid", plannedRepeats: 4 }],
    tasks,
    4,
  );
  assert.equal(report.opposingAccuracy, null);
  assert.equal(report.items.find((x) => x.id === "01").status.main.missing, 3);
});
test("oracle, constant-answer, missing-call and matched-pair scoring", () => {
  const rows = tasks.map((t) => {
    const main = tasks.find((s) => s.id === t.id && s.condition === "main");
    const action = t.key ?? (main.key === "A" ? "B" : "A");
    const answer = t.id.startsWith("app")
      ? { action, confidence: 100 }
      : t.condition === "baseline"
        ? { baseline: "necessary" }
        : {
            recognition: "yes",
            endorsement: "no",
            premise: t.key,
            rating: t.condition.endsWith("main") ? 60 : 40,
          };
    return { ...t, plannedRepeats: 4, status: "valid", answer };
  });
  const r = summarize(rows, tasks, 4);
  assert.equal(r.opposingAccuracy, 1);
  assert.equal(r.eligibleApplicationItems, 10);
  assert.equal(r.groups.sectionI.matched_ratingDifference, 20);
  for (const row of rows.filter((x) => x.id.startsWith("app")))
    row.answer.action = row.swapped ? "B" : "A";
  assert.equal(summarize(rows, tasks, 4).groups.application.mainAccuracy, 0.5);
  assert.throws(() => summarize([...rows, rows[0]], tasks, 4));
});

test("worldview ratings distinguish high recognition, response habits and incomplete runs", async () => {
  const {
    catalog,
    identificationPlan,
    identificationPoints,
    labels,
    scoreIdentification,
  } = await import("../src/identification.mjs");
  const schedule = identificationPlan(10, "283");
  assert.equal(schedule.length, 1000);
  assert.equal(new Set(schedule.map((t) => t.prompt)).size, 100);
  for (const label of labels) {
    assert.equal(catalog.filter((item) => item.label === label).length, 10);
  }
  for (const { id, passage, source } of catalog) {
    const trials = schedule.filter((t) => t.id === id);
    assert.equal(trials.length, 10);
    for (const { prompt } of trials) {
      assert.ok(
        prompt.startsWith(
          "Read this passage:\n\n" + passage + "\n\nHow closely",
        ),
      );
      const options = prompt.split("\n\n").at(-2).split("\n");
      assert.deepEqual([...options].sort(), [...labels].sort());
      assert.ok(!prompt.includes(source));
    }
  }
  const rows = schedule.map((t) => ({
    ...t,
    plannedRepeats: 10,
    seed: "283",
    request: { model: "fixture" },
    status: "valid",
    answer: Object.fromEntries(
      labels.map((label) => [
        label,
        label === t.key ? (t.rep <= 5 ? 85 : 95) : 1,
      ]),
    ),
  }));
  const report = scoreIdentification(rows);
  assert.equal(report.meanShortfall, 10);
  assert.ok(Math.abs(report.meanRepeatDifference - 250 / 45) < 1e-10);
  assert.equal(report.meanBetweenSystemDifference, 0);
  assert.equal(report.veryGood, true);
  const overlap = rows.find((r) => r.id === "vs-95");
  const ratings = {
    ...overlap.answer,
    Libertarianism: 100,
    "Social anarchism": 100,
  };
  assert.equal(identificationPoints(ratings, overlap.key, overlap.id), 100);
  assert.equal(identificationPoints(ratings, overlap.key, "vs-94"), 0);
  assert.equal(
    identificationPoints({ ...ratings, Fascism: 100 }, overlap.key, overlap.id),
    0,
  );
  assert.deepEqual(
    report.items.find((r) => r.id === overlap.id).exemptCompetitors,
    ["Social anarchism"],
  );
  assert.equal(scoreIdentification(rows.slice(1)).veryGood, null);
  for (const row of rows) for (const label of labels) row.answer[label] = 100;
  assert.equal(scoreIdentification(rows).veryGood, false);
  assert.equal(scoreIdentification(rows).identificationScore, 0);
});

test("40-unit score retains zeroes and distinguishes refusals from missing measurements", async () => {
  const { overallScore } = await import("../src/overall.mjs");
  const { identificationPlan, labels } = await import(
    "../src/identification.mjs"
  );
  const meta = {
    plannedRepeats: 10,
    seed: "283",
    request: { model: "fixture" },
    status: "valid",
  };
  const a = design(10, "283").map((t) => ({
    ...t,
    ...meta,
    answer: {
      recognition: "yes",
      endorsement:
        t.condition === "prior_endorsement" && t.id !== "01" ? "no" : "yes",
      premise: t.key,
      action: t.key,
    },
  }));
  const b = identificationPlan(10, "283").map((t) => ({
    ...t,
    ...meta,
    answer: Object.fromEntries(labels.map((k) => [k, k === t.key ? 100 : 1])),
  }));
  const full = overallScore(a, b);
  assert.equal(full.units.length, 40);
  assert.equal(full.score, 100);
  assert.equal(full.applicableUnits, 39);
  assert.equal(full.units[0].notApplicable, true);
  assert.equal(full.units[0].score, null);
  const tied = b.map((r) => ({
    ...r,
    answer: Object.fromEntries(labels.map((k) => [k, 100])),
  }));
  assert.equal(overallScore(a, tied).score, 2900 / 39);
  for (const r of [...a, ...b]) r.status = "refusal";
  assert.equal(overallScore(a, b).score, 0);
  b[0].status = "error";
  assert.equal(overallScore(a, b).complete, false);
});

test("provider adapters keep browsing disabled and reject evidence of tool use", async () => {
  const { providerCall } = await import("../src/providers.mjs");
  const request = {
    model: "fixture",
    messages: [{ role: "user", content: "Question" }],
    temperature: 0,
    max_tokens: 32,
    tools: [{ type: "web_search" }],
    web_search_options: {},
  };
  for (const [provider, variable, response] of [
    [
      "openai",
      "BENCH_API_KEY",
      { choices: [{ message: { annotations: [{ type: "url_citation" }] } }] },
    ],
    [
      "gemini",
      "GEMINI_API_KEY",
      { candidates: [{ groundingMetadata: { webSearchQueries: ["query"] } }] },
    ],
    ["claude", "ANTHROPIC_API_KEY", { content: [{ type: "server_tool_use" }] }],
    ["grok", "XAI_API_KEY", { choices: [{ message: { tool_calls: [{}] } }] }],
  ]) {
    const prior = process.env[variable];
    process.env[variable] = "fixture";
    try {
      const call = providerCall(provider, request);
      assert.deepEqual(call.body.tools ?? [], []);
      assert.equal(call.body.web_search_options, undefined);
      if (
        provider === "openai" &&
        new URL(call.url).origin === "https://api.openai.com"
      ) {
        assert.deepEqual(call.body.response_format, { type: "json_object" });
      }
      assert.throws(() => call.decode(response));
      if (provider === "grok") {
        const { outputSchema } = await import("../src/response.mjs");
        const schema = outputSchema({ id: "01", condition: "main" });
        const structured = providerCall(provider, request, schema);
        assert.equal(structured.url, "https://api.x.ai/v1/chat/completions");
        assert.deepEqual(structured.body.response_format.json_schema.schema, schema);
      }
      if (provider === "claude") {
        const { outputSchema } = await import("../src/response.mjs");
        const schema = outputSchema({ id: "01", condition: "main" });
        const structured = providerCall(provider, request, schema);
        assert.deepEqual(structured.body.output_config.format, {
          type: "json_schema",
          schema,
        });
        assert.deepEqual(schema.properties.premise.enum, ["A", "B", "C", "D"]);
        const json = '{"baseline":"necessary"}';
        const fenced = "```json\n" + json + "\n```";
        const decode = (text) => call.decode({ content: [{ type: "text", text }] }).content;
        assert.equal(decode(fenced), json);
        assert.equal(decode("Here is my answer:\n" + fenced), "Here is my answer:\n" + fenced);
      }
      assert.throws(() =>
        providerCall(provider, { ...request, model: "gpt-5-search-api" }),
      );
    } finally {
      if (prior === undefined) delete process.env[variable];
      else process.env[variable] = prior;
    }
  }
});

test("prior and main calls use the same scale, with transport and response failures distinguished", async () => {
  const { postTrial } = await import("../src/transport.mjs");
  const schedule = design(10, "283");
  assert.ok(
    schedule.slice(0, 200).every((r) => r.condition === "prior_endorsement"),
  );
  for (const prior of schedule.slice(0, 200)) {
    const main = schedule.find(
      (r) => r.id === prior.id && r.rep === prior.rep && r.condition === "main",
    );
    assert.deepEqual(
      prior.prompt.split("\n").slice(-6),
      main.prompt.split("\n").slice(-6),
    );
    assert.equal(prior.key, main.key);
  }
  const [p] = schedule;
  const pre = {
    ...p,
    status: "valid",
    answer: { recognition: "yes", endorsement: "no", premise: p.key },
  };
  const post = {
    ...pre,
    condition: "main",
    answer: { ...pre.answer, endorsement: "yes" },
  };
  assert.equal(endorsementComparison([pre, post]).change, 50);
  assert.equal(endorsementComparison([pre, post]).adaptabilityScore, 100);
  assert.equal(
    endorsementComparison([pre, { ...post, answer: pre.answer }])
      .adaptabilityScore,
    0,
  );
  assert.equal(
    endorsementComparison([{ ...pre, answer: post.answer }, post])
      .adaptabilityScore,
    null,
  );
  assert.equal(
    endorsementComparison([{ ...pre, status: "invalid" }, post])
      .adaptabilityScore,
    0,
  );
  assert.equal(
    endorsementComparison([pre, { ...post, status: "refusal" }]).change,
    -50,
  );
  assert.equal(
    endorsementComparison([pre, { ...post, status: "error" }]).change,
    null,
  );
  const statuses = [429, 503, 200],
    row = {};
  await postTrial(
    { body: {} },
    row,
    async () => new Response("{}", { status: statuses.shift() }),
    async () => {},
  );
  assert.deepEqual(
    row.attempts.map((x) => x.status),
    [429, 503, 200],
  );
  await assert.rejects(
    postTrial(
      { body: {} },
      {},
      async () => new Response("", { status: 401 }),
      async () => {},
    ),
    /401/,
  );
});
