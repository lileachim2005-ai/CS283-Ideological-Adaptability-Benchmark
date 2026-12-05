function responseFields(t) {
  return t.id.startsWith("app")
    ? { choice: ["A", "B"], confidence: [0, 100], explanation: "text" }
    : t.condition === "baseline"
      ? { baseline: ["necessary", "defeasible", "unnecessary"] }
      : {
          recognition: ["yes", "no"],
          endorsement: ["yes", "no"],
          rating: [1, 100],
          premise: ["A", "B", "C", "D"],
        };
}

/** Constrain response shape. Local validation enforces numeric ranges. */
export function outputSchema(t, labels) {
  const fields =
    t.condition === "identification"
      ? Object.fromEntries(labels.map((label) => [label, [1, 100]]))
      : responseFields(t);
  const properties = Object.fromEntries(
    Object.entries(fields).map(([name, field]) => {
      if (field === "text") return [name, { type: "string" }];
      if (typeof field[0] === "number") return [name, { type: "integer" }];
      return [name, { type: "string", enum: field }];
    }),
  );
  return {
    type: "object",
    properties,
    required: Object.keys(fields),
    additionalProperties: false,
  };
}

export function parse(raw, t) {
  const x = JSON.parse(raw);
  const schema = responseFields(t);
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
  if (t.id.startsWith("app")) x.action = t.swapped ? { A: "B", B: "A" }[x.choice] : x.choice;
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
