import fs from "node:fs";
import { overallScore } from "../src/overall.mjs";
const files = process.argv.slice(2);
if (files.length !== 2)
  throw Error("Supply the adaptability log and the identification log.");
const logs = files.map((f) =>
  fs
    .readFileSync(f, "utf8")
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map(JSON.parse),
);
console.log(JSON.stringify(overallScore(...logs), null, 2));
