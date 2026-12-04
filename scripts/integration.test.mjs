import { test } from "node:test";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
const exec = promisify(execFile);
test("run, score and compare against an isolated local endpoint", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "cs283-"));
  const log = path.join(dir, "run.jsonl");
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const { messages } = JSON.parse(body);
    assert.equal(messages.length, 1);
    const prompt = messages[0].content;
    const answer = prompt.includes("confidence (integer")
      ? { choice: "A", confidence: 75, explanation: "fixture" }
      : prompt.includes("field baseline")
        ? { baseline: "necessary" }
        : { recognition: "yes", endorsement: "no", rating: 60, premise: "A" };
    res.end(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(answer) } }],
      }),
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await exec(
      process.execPath,
      ["benchmark.mjs", "run", "--model", "fixture", "--output", log],
      {
        env: {
          ...process.env,
          BENCH_API_KEY: "",
          BENCH_BASE_URL: "http://127.0.0.1:" + server.address().port,
        },
      },
    );
    assert.equal((await readFile(log, "utf8")).trim().split("\n").length, 1600);
    const { stdout } = await exec(process.execPath, [
      "benchmark.mjs",
      "score",
      "--output",
      log,
    ]);
    assert.equal(JSON.parse(stdout).groups.application.mainAccuracy, 0.5);
    const cmp = await exec(process.execPath, ["scripts/compare.mjs", log, log]);
    assert.equal(JSON.parse(cmp.stdout).all.meanDifference, 0);
  } finally {
    server.close();
    await rm(dir, { recursive: true, force: true });
  }
});
