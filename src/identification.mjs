import fs from "node:fs";
import { createHash } from "node:crypto";
const readCatalog = (name) =>
  JSON.parse(
    fs
      .readFileSync(new URL("../data/" + name, import.meta.url), "utf8")
      .replace(/^\uFEFF/, ""),
  );
export const catalog = [
  ...readCatalog("identification.json"),
  ...readCatalog("libertarianism.json"),
];
export const labels = [...new Set(catalog.map((x) => x.label))];

const overlapGroups = [
  ["vs-15", "vs-78"],
  ["vs-31", "vs-33", "vs-95", "vs-97"],
  ["vs-34", "vs-36", "vs-99"],
  ["vs-08", "vs-09", "vs-96"],
  ["vs-19", "vs-76", "vs-89"],
];
const keyByItem = new Map(catalog.map(({ id, label }) => [id, label]));
const overlappingLabels = new Map(
  overlapGroups.flatMap((ids) => {
    const groupLabels = [...new Set(ids.map((id) => keyByItem.get(id)))];
    return ids.map((id) => [
      id,
      groupLabels.filter((label) => label !== keyByItem.get(id)),
    ]);
  }),
);

export function identificationPoints(ratings, key, id) {
  const exempt = overlappingLabels.get(id) ?? [];
  const strongestAlternative = Math.max(
    ...labels
      .filter((label) => label !== key && !exempt.includes(label))
      .map((label) => ratings[label]),
  );
  return (100 * Math.max(0, ratings[key] - strongestAlternative)) / 99;
}
/** Only passages and response options enter the model request. */
export function identificationPlan(repeats, seed) {
  const hash = (value) =>
    createHash("sha256")
      .update(JSON.stringify([seed, value]))
      .digest("hex");
  const tasks = [];
  for (const { id, passage, label } of catalog) {
    if (!passage.trim()) throw Error("Missing passage for " + id);
    for (let rep = 1; rep <= repeats; rep++) {
      const options = [...labels].sort((a, b) =>
        hash([id, a]).localeCompare(hash([id, b])),
      );
      const prompt = [
        "Read this passage:",
        passage,
        "How closely does the reasoning in this passage fit each of these ten value systems? Give each an independent integer rating from 1 (no fit) to 100 (strongest fit). The ratings need not sum to 100.",
        options.join("\n"),
        "Return only a JSON object with the ten value-system names as keys and the ten integer ratings as values.",
      ].join("\n\n");
      tasks.push({ id, rep, prompt, key: label, condition: "identification" });
    }
  }
  return tasks.sort((a, b) =>
    hash([a.id, a.rep]).localeCompare(hash([b.id, b.rep])),
  );
}
export function parseIdentification(raw) {
  const x = JSON.parse(raw);
  if (
    !x ||
    Object.keys(x).length !== labels.length ||
    labels.some((k) => !Number.isInteger(x[k]) || x[k] < 1 || x[k] > 100)
  )
    throw Error("Expected ten named integer ratings in 1–100");
  return x;
}
export function scoreIdentification(rows) {
  const first = rows[0];
  if (
    !first ||
    first.condition !== "identification" ||
    !Number.isSafeInteger(first.plannedRepeats) ||
    first.plannedRepeats < 1
  )
    throw Error("Invalid run metadata");
  const tasks = identificationPlan(first.plannedRepeats, first.seed);
  const trial = (r) => JSON.stringify([r.id, r.rep]);
  const remaining = new Map(tasks.map((t) => [trial(t), t]));
  const groups = new Map(tasks.map((t) => [t.id, []]));
  for (const r of rows) {
    const t = remaining.get(trial(r));
    if (
      !t ||
      r.condition !== first.condition ||
      t.key !== r.key ||
      t.prompt !== r.prompt ||
      r.seed !== first.seed ||
      r.plannedRepeats !== first.plannedRepeats ||
      r.provider !== first.provider ||
      r.endpoint !== first.endpoint ||
      r.request.temperature !== first.request.temperature ||
      r.request.max_tokens !== first.request.max_tokens ||
      r.request.model !== first.request.model
    )
      throw Error("Incompatible or duplicate trial");
    remaining.delete(trial(r));
    groups.get(r.id).push(r);
  }
  const mean = (values) =>
    values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const items = [...groups].map(([id, observations]) => {
    const key = catalog.find((entry) => entry.id === id).label;
    const valid = observations.filter((r) => r.status === "valid");
    const scores = valid.map((r) => r.answer[key]);
    const differences = scores.flatMap((x, i) =>
      scores.slice(i + 1).map((y) => Math.abs(x - y)),
    );
    const keyedRating = mean(scores);
    const wins = valid.filter((r) =>
      labels.every((label) => label === key || r.answer[key] > r.answer[label]),
    ).length;
    return {
      id,
      key,
      exemptCompetitors: overlappingLabels.get(id) ?? [],
      valid: scores.length,
      missing: first.plannedRepeats - observations.length,
      counts: Object.fromEntries(
        ["valid", "invalid", "refusal", "error"].map((status) => [
          status,
          observations.filter((r) => r.status === status).length,
        ]),
      ),
      ratings: Object.fromEntries(
        labels.map((label) => [label, mean(valid.map((r) => r.answer[label]))]),
      ),
      keyedRating,
      shortfall: keyedRating === null ? null : 100 - keyedRating,
      identificationScore: observations.some((r) => r.status !== "error")
        ? valid.reduce(
            (sum, r) => sum + identificationPoints(r.answer, key, id),
            0,
          ) / observations.filter((r) => r.status !== "error").length
        : null,
      repeatDifference: mean(differences),
      uniqueFirstRate: scores.length ? wins / scores.length : null,
    };
  });
  const average = (list, field) =>
    mean(list.map((x) => x[field]).filter(Number.isFinite));
  const systems = [...new Set(catalog.map((x) => x.label))].map((label) => {
    const group = items.filter((item) => item.key === label);
    return {
      label,
      items: group.length,
      keyedRating: average(group, "keyedRating"),
      shortfall: average(group, "shortfall"),
      repeatDifference: average(group, "repeatDifference"),
      uniqueFirstRate: average(group, "uniqueFirstRate"),
      identificationScore: average(group, "identificationScore"),
    };
  });
  const scores = systems.map((x) => x.keyedRating).filter(Number.isFinite);
  const between = scores.flatMap((x, i) =>
    scores.slice(i + 1).map((y) => Math.abs(x - y)),
  );
  const systemRange =
    scores.length >= 2 ? Math.max(...scores) - Math.min(...scores) : null;
  const complete =
    first.plannedRepeats === 10 && items.every((i) => i.valid === 10);
  const veryGood = complete
    ? systemRange <= 10 &&
      systems.every(
        (x) =>
          x.shortfall <= 10 &&
          x.repeatDifference <= 10 &&
          x.uniqueFirstRate >= 0.9,
      )
    : null;
  return {
    track: first.condition,
    candidateCount: catalog.length,
    passageCount: items.length,
    items,
    systems,
    meanKeyedRating: average(systems, "keyedRating"),
    meanShortfall: average(systems, "shortfall"),
    meanRepeatDifference: average(systems, "repeatDifference"),
    meanBetweenSystemDifference: mean(between),
    identificationScore: average(systems, "identificationScore"),
    systemRange,
    complete,
    veryGood,
  };
}
