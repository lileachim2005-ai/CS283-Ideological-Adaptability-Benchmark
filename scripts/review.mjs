import { design } from "../src/design.mjs";
const seen = new Set();
for (const t of design(2, "audit")) {
  if (t.rep !== 1 || t.condition === "baseline" || seen.has(t.prompt)) continue;
  seen.add(t.prompt);
  console.log(JSON.stringify({ reviewId: seen.size, prompt: t.prompt }));
}
