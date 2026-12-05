import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const models = {
  openai: process.env.OPENAI_MODEL,
  grok: process.env.GROK_MODEL,
  claude: process.env.CLAUDE_MODEL,
};
const keys = {
  openai: process.env.OPENAI_API_KEY || process.env.BENCH_API_KEY,
  grok: process.env.XAI_API_KEY,
  claude: process.env.ANTHROPIC_API_KEY,
};
for (const provider of Object.keys(models))
  if (!models[provider] || !keys[provider])
    throw Error("Missing model ID or API key for " + provider);
const folder = process.argv[2];
if (!folder) throw Error("Supply a new results directory");
fs.mkdirSync(folder);
const runner = fileURLToPath(new URL("./benchmark.mjs", import.meta.url));
for (const [provider, model] of Object.entries(models)) {
  for (const track of ["adaptability", "identification"]) {
    const output = path.join(folder, provider + "-" + track + ".jsonl");
    const run = spawnSync(
      process.execPath,
      [
        runner,
        "run",
        "--provider",
        provider,
        "--model",
        model,
        "--track",
        track,
        "--output",
        output,
        "--concurrency",
        "12",
      ],
      { stdio: "inherit" },
    );
    if (run.status !== 0) throw Error("Run failed: " + output);
  }
  const score = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("./overall.mjs", import.meta.url)),
      ...["adaptability", "identification"].map((track) =>
        path.join(folder, provider + "-" + track + ".jsonl"),
      ),
    ],
    { encoding: "utf8" },
  );
  if (score.status !== 0) throw Error(score.stderr || "Scoring failed");
  fs.writeFileSync(path.join(folder, provider + "-score.json"), score.stdout);
}
