import fs from "node:fs";

const [reportPath] = process.argv.slice(2);
if (!reportPath) throw Error("Usage: node scripts/report.mjs SCORE.json");

const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
const sections = new Map([
  ["Civilization", { count: 0, scores: [] }],
  ["Application", { count: 0, scores: [] }],
  ["Identification", { count: 0, scores: [] }],
]);

for (const unit of report.units) {
  const section =
    unit.section ??
    (/^\d+$/.test(unit.id)
      ? "Civilization"
      : unit.id.startsWith("app")
        ? "Application"
        : "Identification");
  const group = sections.get(section);
  group.count++;
  if (Number.isFinite(unit.score)) group.scores.push(unit.score);
}

const mean = (scores) =>
  scores.length
    ? (scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(2)
    : "—";
const scores = [...sections.values()].flatMap((group) => group.scores);

console.log(report.model + "\n");
console.log("| Section | Score / 100 | Units scored |");
console.log("|---|---:|---:|");
for (const [name, group] of sections) {
  console.log(
    `| ${name} | ${mean(group.scores)} | ${group.scores.length}/${group.count} |`,
  );
}
console.log(
  `| Overall | ${report.complete ? mean(scores) : "—"} | ${scores.length}/${report.units.length} |`,
);

if (report.units.some((unit) => unit.shared === true)) {
  const commonCivilization = report.units
    .filter((unit) => unit.section === "Civilization" && unit.shared)
    .map((unit) => unit.score);
  const commonUnits = [
    ...commonCivilization,
    ...sections.get("Application").scores,
    ...sections.get("Identification").scores,
  ];
  console.log(
    `| Civilization on shared scenarios | ${mean(commonCivilization)} | ${commonCivilization.length} |`,
  );
  console.log(`| Overall on shared units | ${mean(commonUnits)} | ${commonUnits.length} |`);
}
