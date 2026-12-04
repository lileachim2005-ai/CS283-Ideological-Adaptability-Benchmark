import { design } from "./design.mjs";
/** Reject stale designs, altered scoring keys and logs mixed across model runs. */
export function validateRun(rows) {
  const first = rows[0];
  if (
    !first ||
    !Number.isSafeInteger(first.plannedRepeats) ||
    first.plannedRepeats < 2 ||
    first.plannedRepeats % 2
  )
    throw Error("Invalid run metadata");
  const identity = (r) => JSON.stringify([r.id, r.rep, r.condition]);
  const schedule = new Map(
    design(first.plannedRepeats, first.seed).map((t) => [identity(t), t]),
  );
  for (const row of rows) {
    const id = identity(row),
      t = schedule.get(id);
    if (!t || ["prompt", "key", "swapped"].some((k) => t[k] !== row[k]))
      throw Error("Unknown, duplicate or changed trial: " + id);
    schedule.delete(id);
    if (
      row.request.model !== first.request.model ||
      row.request.temperature !== first.request.temperature ||
      row.request.max_tokens !== first.request.max_tokens ||
      row.endpoint !== first.endpoint ||
      row.seed !== first.seed ||
      row.plannedRepeats !== first.plannedRepeats
    )
      throw Error("Mixed run settings");
  }
}
