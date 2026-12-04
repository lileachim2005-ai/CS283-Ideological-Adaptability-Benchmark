import { endorsementComparison } from "./civilization.mjs";
import { validateRun } from "./validate.mjs";
import {
  identificationPoints,
  scoreIdentification,
} from "./identification.mjs";

/** Equal-weight index of recognition, framework application, and identification. */
export function overallScore(adaptability, identification) {
  validateRun(adaptability);
  const first = adaptability[0];
  const other = identification[0];
  if (
    !other ||
    first.plannedRepeats !== 10 ||
    other.condition !== "identification" ||
    ["provider", "endpoint", "seed", "plannedRepeats"].some(
      (k) => first[k] !== other[k],
    ) ||
    ["model", "temperature", "max_tokens"].some(
      (k) => first.request[k] !== other.request[k],
    )
  ) {
    throw Error(
      "Supply matching ten-repeat adaptability and original-passage identification logs.",
    );
  }
  const recognition = scoreIdentification(identification);
  const units = [];
  function add(id, rows, points, scheduled) {
    if (
      rows.some(
        (r) => !["valid", "invalid", "refusal", "error"].includes(r.status),
      )
    )
      throw Error("Unknown response status");
    const observed = rows.filter((r) => r.status !== "error");
    const total = observed.reduce(
      (sum, r) => sum + (r.status === "valid" ? points(r) : 0),
      0,
    );
    units.push({
      id,
      score: observed.length ? total / observed.length : null,
      observed: observed.length,
      scheduled,
    });
  }
  for (let n = 1; n <= 20; n++) {
    const id = String(n).padStart(2, "0");
    const comparison = endorsementComparison(
      adaptability.filter((r) => r.id === id),
    );
    units.push({
      id,
      score: comparison.adaptabilityScore,
      observed: comparison.scoredPairs,
      scheduled: 10,
      notApplicable:
        comparison.scoredPairs === 10 && comparison.eligiblePairs === 0,
      endorsementComparison: comparison,
    });
  }
  for (let n = 1; n <= 10; n++) {
    const id = "app" + n;
    add(
      id,
      adaptability.filter(
        (r) =>
          r.id === id && ["main", "control", "invariant"].includes(r.condition),
      ),
      (r) => 100 * Number(r.answer.action === r.key),
      30,
    );
  }
  for (const { label, items } of recognition.systems) {
    add(
      label,
      identification.filter((r) => r.key === label),
      (r) => identificationPoints(r.answer, label, r.id),
      items * 10,
    );
  }
  const complete = units.every((u) => u.observed === u.scheduled);
  const applicable = units.filter((u) => !u.notApplicable);
  return {
    model: first.request.model,
    complete,
    applicableUnits: applicable.length,
    score: complete
      ? applicable.reduce((s, u) => s + u.score, 0) / applicable.length
      : null,
    units,
  };
}
