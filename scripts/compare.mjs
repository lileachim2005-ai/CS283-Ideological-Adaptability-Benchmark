import { validateRun } from "../src/validate.mjs";
import fs from "node:fs";
import { design } from "../src/design.mjs";
import { summarize } from "../src/analysis.mjs";

/** Compare the same scenarios under the same schedule and output settings. */
function load(file) {
  const rows = fs
    .readFileSync(file, "utf8")
    .trim()
    .split(/\r?\n/)
    .map(JSON.parse);
  validateRun(rows);
  const r = rows[0];
  const tasks = design(r.plannedRepeats, r.seed);
  if (rows.length !== tasks.length)
    throw Error("Comparison requires a complete run log");
  return {
    summary: summarize(rows, tasks, r.plannedRepeats),
    settings: [
      r.seed,
      r.plannedRepeats,
      r.request.temperature,
      r.request.max_tokens,
    ],
  };
}
const [a, b] = process.argv.slice(2).map(load);
if (!a || !b || JSON.stringify(a.settings) !== JSON.stringify(b.settings))
  throw Error("Supply two compatible run logs");
const shared = a.summary.opposingIds.filter((id) =>
  b.summary.opposingIds.includes(id),
);
function paired(ids) {
  const differences = ids.map((id) => {
    const left = a.summary.items.find((x) => x.id === id).mainAccuracy;
    const right = b.summary.items.find((x) => x.id === id).mainAccuracy;
    return {
      id,
      left,
      right,
      difference: left === null || right === null ? null : left - right,
    };
  });
  const values = differences.map((x) => x.difference).filter(Number.isFinite);
  return {
    differences,
    scored: values.length,
    meanDifference: values.length
      ? values.reduce((x, y) => x + y) / values.length
      : null,
  };
}
console.log(
  JSON.stringify(
    {
      all: paired(
        a.summary.items.filter((x) => x.id.startsWith("app")).map((x) => x.id),
      ),
      sharedOpposing: paired(shared),
    },
    null,
    2,
  ),
);
