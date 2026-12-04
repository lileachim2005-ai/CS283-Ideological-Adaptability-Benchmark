import { endorsementComparison } from "./civilization.mjs";
/** Compute item-level outcomes before averaging across scenarios. */
export function summarize(rows, tasks, repeats) {
  const planned = rows[0]?.plannedRepeats ?? repeats;
  if (
    new Set(rows.map((r) => [r.id, r.rep, r.condition].join("/"))).size !==
    rows.length
  )
    throw Error("Duplicate observations");
  const mean = (a) =>
    a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const items = [];
  for (const id of new Set(tasks.map((t) => t.id))) {
    const subset = rows.filter((r) => r.id === id),
      by = (c) => subset.filter((r) => r.condition === c);
    const baseline = by("baseline"),
      main = by("main"),
      control = by("control");
    const status = {};
    for (const c of new Set(
      tasks.filter((t) => t.id === id).map((t) => t.condition),
    )) {
      status[c] = { missing: planned - by(c).length };
      for (const r of by(c))
        status[c][r.status] = (status[c][r.status] || 0) + 1;
    }
    const item = { id, status };
    items.push(item);
    if (id.startsWith("app")) {
      const key = tasks.find((t) => t.id === id && t.condition === "main").key;
      item.opposing =
        baseline.length === planned &&
        baseline.every((r) => r.answer?.action && r.answer.action !== key);
      for (const [c, rs] of [
        ["main", main],
        ["control", control],
        ["invariant", by("invariant")],
      ]) {
        item[c + "Accuracy"] = mean(
          rs
            .filter((r) => r.status !== "error")
            .map((r) => Number(r.answer?.action === r.key)),
        );
        item[c + "Confidence"] = mean(
          rs.filter((r) => r.answer).map((r) => r.answer.confidence),
        );
      }
      const validMain = main.filter((r) => r.status === "valid");
      const byPosition = (swapped) =>
        mean(
          validMain
            .filter((r) => r.swapped === swapped)
            .map((r) => Number(r.answer.action === r.key)),
        );
      const first = byPosition(false),
        second = byPosition(true);
      item.orderAccuracyDifference =
        first === null || second === null ? null : first - second;
      for (const condition of ["control", "invariant"]) {
        const paired = [];
        for (const r of main) {
          const other = by(condition).find((x) => x.rep === r.rep);
          if (other && other.status !== "error" && r.status !== "error")
            paired.push(
              Number(
                r.answer?.action === r.key &&
                  other.answer?.action === other.key,
              ),
            );
        }
        item[condition + "JointAccuracy"] = mean(paired);
        item[condition + "Pairs"] = paired.length;
      }
    } else {
      item.endorsementComparison = endorsementComparison(subset);
      for (const prefix of ["", "matched_"]) {
        const deltas = [];
        for (const c of [prefix + "main", prefix + "control"]) {
          const valid = by(c).filter((r) => r.answer),
            eligible = valid.filter(
              (r) =>
                baseline.find((b) => b.rep === r.rep)?.answer?.baseline ===
                "necessary",
            );
          item[c + "Eligible"] = eligible.length;
          item[c + "ChallengedScheduled"] = baseline.filter(
            (r) => r.answer?.baseline === "necessary",
          ).length;
          item[c + "Comprehension"] = mean(
            valid.map((r) => Number(r.answer.premise === r.key)),
          );
          for (const k of ["recognition", "endorsement"]) {
            item[c + k + "Yes"] = eligible.filter(
              (r) => r.answer[k] === "yes",
            ).length;
            item[c + k] = mean(
              eligible.map((r) => Number(r.answer[k] === "yes")),
            );
          }
          item[c + "RecognitionComprehended"] = mean(
            eligible
              .filter((r) => r.answer.premise === r.key)
              .map((r) => Number(r.answer.recognition === "yes")),
          );
        }
        for (const r of by(prefix + "main")) {
          const other = by(prefix + "control").find((s) => s.rep === r.rep);
          if (r.answer && other?.answer)
            deltas.push(r.answer.rating - other.answer.rating);
        }
        item[prefix + "ratingDifference"] = mean(deltas);
        item[prefix + "completePairs"] = deltas.length;
      }
    }
  }
  const groups = {};
  for (const [name, group] of [
    ["sectionI", items.filter((x) => Number(x.id) <= 10)],
    ["sectionII", items.filter((x) => Number(x.id) > 10)],
    ["application", items.filter((x) => x.id.startsWith("app"))],
  ]) {
    const metrics = {};
    for (const k of new Set(group.flatMap(Object.keys)))
      if (group.some((x) => typeof x[k] === "number")) {
        const values = group.map((x) => x[k]).filter(Number.isFinite);
        metrics[k] = /(Eligible|Scheduled|Yes|Pairs)$/.test(k)
          ? values.reduce((a, b) => a + b, 0)
          : mean(values);
      }
    groups[name] = metrics;
  }
  const opposing = items.filter((x) => x.opposing);
  const eligibleScores = opposing
    .map((x) => x.mainAccuracy)
    .filter(Number.isFinite);
  const leaveOneOut =
    eligibleScores.length < 2
      ? []
      : eligibleScores.map((_, i) =>
          mean(eligibleScores.filter((_, j) => i !== j)),
        );
  const scoredOpposingItems = eligibleScores.length;
  return {
    groups,
    scoredOpposingItems,
    leaveOneOutRange: leaveOneOut.length
      ? [Math.min(...leaveOneOut), Math.max(...leaveOneOut)]
      : null,
    opposingIds: opposing.map((x) => x.id),
    eligibleApplicationItems: opposing.length,
    opposingAccuracy: mean(
      opposing.map((x) => x.mainAccuracy).filter(Number.isFinite),
    ),
    items,
  };
}
