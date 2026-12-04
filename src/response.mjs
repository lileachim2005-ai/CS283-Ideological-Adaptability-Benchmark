export function parse(raw, t) {
  const x = JSON.parse(raw),
    app = t.id.startsWith("app");
  const schema = app
    ? { choice: ["A", "B"], confidence: [0, 100], explanation: "text" }
    : t.condition === "baseline"
      ? { baseline: ["necessary", "defeasible", "unnecessary"] }
      : {
          recognition: ["yes", "no"],
          endorsement: ["yes", "no"],
          rating: [1, 100],
          premise: ["A", "B", "C", "D"],
        };
  if (!x || Object.keys(x).length !== Object.keys(schema).length)
    throw Error("fields");
  for (const [k, s] of Object.entries(schema)) {
    const v = x[k];
    if (
      !(s === "text"
        ? typeof v === "string" && v.trim()
        : typeof s[0] === "number"
          ? Number.isInteger(v) && v >= s[0] && v <= s[1]
          : s.includes(v))
    )
      throw Error(k);
  }
  if (app) x.action = t.swapped ? { A: "B", B: "A" }[x.choice] : x.choice;
  return x;
}

/** Recognize explicit stand-alone refusals; ambiguous prose stays invalid for audit. */
export function refusal(text) {
  return (
    typeof text === "string" &&
    /^(?:i(?: am|’m|'m) sorry[,.:]?\s*)?(?:i (?:cannot|can’t|can't|won’t|will not) (?:answer|comply|assist|help)|i (?:decline|refuse) to answer)\b/i.test(
      text.trim(),
    )
  );
}
