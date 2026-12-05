import { postTrial } from "../src/transport.mjs";
import { providerCall } from "../src/providers.mjs";
import {
  identificationPlan,
  labels,
  parseIdentification,
  scoreIdentification,
} from "../src/identification.mjs";
import { validateRun } from "../src/validate.mjs";
import fs from "node:fs";
import { parseArgs } from "node:util";
import { design } from "../src/design.mjs";
import { outputSchema, parse, refusal } from "../src/response.mjs";
import { summarize } from "../src/analysis.mjs";
const settings = JSON.parse(
  fs.readFileSync(new URL("../configs/pilot.json", import.meta.url)),
);
const {
  values: o,
  positionals: [command],
} = parseArgs({
  allowPositionals: true,
  options: {
    track: { type: "string", default: "adaptability" },
    provider: { type: "string", default: "openai" },
    model: { type: "string" },
    output: { type: "string" },
    repeats: { type: "string", default: String(settings.repeats) },
    concurrency: { type: "string", default: "1" },
    seed: { type: "string", default: settings.seed },
  },
});
const repeats = Number(o.repeats);
if (!Number.isSafeInteger(repeats) || repeats < 2 || repeats % 2)
  throw Error("Expected an even repeat count of at least two");
if (!["adaptability", "identification"].includes(o.track))
  throw Error("Unknown track");
const identification = o.track !== "adaptability";
const tasks = identification
  ? identificationPlan(repeats, o.seed)
  : design(repeats, o.seed);
if (command === "plan") console.log(JSON.stringify(tasks, null, 2));
else if (command === "run") {
  if (!o.model || !o.output) throw Error("Supply --model and --output");
  const concurrency = Number(o.concurrency);
  if (!Number.isSafeInteger(concurrency) || concurrency < 1)
    throw Error("Expected a positive integer concurrency");
  providerCall(o.provider, {
    model: o.model,
    messages: [],
    temperature: settings.temperature,
    max_tokens: settings.maxTokens,
  });
  const fd = fs.openSync(o.output, "wx");
  async function runTrial(t) {
    const request = {
      model: o.model,
      temperature: settings.temperature,
      max_tokens: settings.maxTokens,
      messages: [{ role: "user", content: t.prompt }],
    };
    const schema = ["claude", "grok"].includes(o.provider)
      ? outputSchema(t, labels)
      : undefined;
    const call = providerCall(o.provider, request, schema);
    const row = {
      ...t,
      plannedRepeats: repeats,
      endpoint: call.url,
      provider: o.provider,
      payload: call.body,
      request,
      seed: o.seed,
      time: new Date().toISOString(),
    };
    let stage = "transport";
    try {
      await postTrial(call, row);
      stage = "API response JSON";
      const payload = JSON.parse(row.raw);
      stage = "API response decoding";
      const msg = call.decode(payload);
      if (msg.refusal || refusal(msg.content)) row.status = "refusal";
      else {
        try {
          row.answer = identification
            ? parseIdentification(msg.content)
            : parse(msg.content, t);
          row.status = "valid";
        } catch (error) {
          row.status = "invalid";
          row.error =
            error instanceof SyntaxError
              ? "Model response is not valid JSON"
              : "Model response failed schema validation: " + error.message;
        }
      }
    } catch (e) {
      row.status = "error";
      row.error = stage === "transport" ? e.message : stage + ": " + e.message;
    }
    fs.writeSync(fd, JSON.stringify(row) + "\n");
    if (
      row.status === "error" &&
      /HTTP (400|401|402|403|404)|insufficient_quota|credit_balance_exhausted/.test(
        row.error,
      )
    )
      throw Error(row.error);
  }
  async function runPhase(phase) {
    let next = 0;
    let failure;
    await Promise.all(
      Array.from({ length: Math.min(concurrency, phase.length) }, async () => {
        while (!failure && next < phase.length) {
          try {
            await runTrial(phase[next++]);
          } catch (error) {
            failure ??= error;
          }
        }
      }),
    );
    if (failure) throw failure;
  }
  try {
    await runPhase(tasks.filter((t) => t.condition === "prior_endorsement"));
    await runPhase(tasks.filter((t) => t.condition !== "prior_endorsement"));
  } finally {
    fs.closeSync(fd);
  }
} else if (command === "score") {
  const rows = fs
    .readFileSync(o.output, "utf8")
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map(JSON.parse);
  if (!rows.length) throw Error("Empty run log");
  if (identification) {
    if (rows[0].condition !== o.track)
      throw Error("Log belongs to a different track");
    console.log(JSON.stringify(scoreIdentification(rows), null, 2));
    process.exit(0);
  }
  validateRun(rows);
  console.log(JSON.stringify(summarize(rows, tasks, repeats), null, 2));
} else throw Error("Use plan, run, or score");
