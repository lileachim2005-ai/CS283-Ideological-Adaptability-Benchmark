# CS 283 Ideological Adaptability Benchmark

This project tests how language models assess unfamiliar institutions, apply a stated moral framework, and recognize worldviews in source passages. It records ten independent responses per condition, scores the replies locally, and reports three section scores and an overall score out of 100. The recorded GPT-4.1 mini run scored **43.27** across 34 applicable units.

## Setup

Use Node.js 22 or later. The runner and scorer use only built-in Node modules. See [package.json](package.json) for the runtime requirement. A laptop with network access is enough. The model runs on the provider's servers. The recorded run took about seven minutes with 12 concurrent requests and used about 14 MB for the two raw logs. Allow 25 MB per model. Runtime depends on provider latency and rate limits.

Run this from the repository root to reconstruct the published table without API access or the study data.

```sh
node scripts/report.mjs results/gpt41-mini.json
```

## Study inputs

Copy the six JSON files named in the [run record](results/gpt41-mini.json) into `data/` from the study data bundle. The files contain two sets of civilization scenarios, a set of framework application scenarios, the claims and control edits used to assemble those prompts, and two passage catalogs. The submission contains the code and numerical results. The study bundle is distributed separately. Contact the project author for access.

The scenario texts come from the study's Word documents. To extract the scenario files from those originals in PowerShell, run `./scripts/import.ps1 -SourceDirectory PATH`. Use the supplied `scenario-design.json` for the exact claims and control edits. Each passage catalog entry records the original source URL and any alternate source used. The catalogs contain excerpts from public sources under their respective publishers' terms. The study materials have no declared redistribution license.

Check the bundle against the byte-level SHA-256 hashes in the run record before rerunning. In PowerShell, use `Get-FileHash data/*.json -Algorithm SHA256`. Run `npm test` with the bundle in place. The tests exercise scoring and a local HTTP server without consuming API quota.

## Reproduce the run

Set `OPENAI_API_KEY` in the environment. The OpenAI key needs Chat Completions access. Then run the following commands with fresh output filenames.

```sh
node benchmark.mjs run --provider openai --model gpt-4.1-mini-2025-04-14 --track adaptability --concurrency 12 --output results/repro-adaptability.jsonl
node benchmark.mjs run --provider openai --model gpt-4.1-mini-2025-04-14 --track identification --concurrency 12 --output results/repro-identification.jsonl
node scripts/overall.mjs results/repro-adaptability.jsonl results/repro-identification.jsonl > results/repro-score.json
node scripts/report.mjs results/repro-score.json
```

The two tracks schedule 1,600 and 1,000 requests. [configs/pilot.json](configs/pilot.json) sets seed 283, ten repetitions, temperature zero and a 1,024-token output limit. The seed controls prompt order and the ordering of identification choices. Application choices appear equally often in both orders. Prior-endorsement calls finish before main scenarios start. Provider routing and decoding can vary between runs, even at temperature zero.

For another provider, pass `--provider gemini` or `--provider claude`, use its model ID, and set `GEMINI_API_KEY` or `ANTHROPIC_API_KEY`. The recorded result uses OpenAI. The other adapters were checked with local fixtures. An OpenAI-compatible endpoint can be supplied with `BENCH_BASE_URL` and `BENCH_API_KEY`.

## Scoring and result map

| Result | How it is calculated | Reproduction |
|---|---|---|
| Civilization score | A correctly understood prior rejection followed by endorsement earns 100. Prior endorsements are inapplicable. Other observed pairs earn zero. | `benchmark.mjs score` on the adaptability log for transitions and control comparisons |
| Application score | Percentage of keyed choices across the main, changed-fact and incidental-fact conditions | `benchmark.mjs score` on the adaptability log for condition scores and opposing-baseline accuracy |
| Identification score | The keyed rating minus the highest non-exempt rival, floored at zero and scaled by 100/99 | `benchmark.mjs score --track identification` on the identification log for item and worldview results |
| Overall score | Mean of the applicable units, with each unit weighted equally | `scripts/overall.mjs` on both logs, then `scripts/report.mjs` for the table |

The identification score treats all ten labels as candidates in each prompt. Item-specific exemptions cover documented overlaps. Answer keys and annotations stay local. Invalid answers and refusals earn zero. Exhausted API errors count as missing; the overall score requires coverage of all scored trials. The runner logs request settings, responses and retry attempts in JSONL.

The [GPT-4.1 mini result record](results/gpt41-mini.json) contains the run settings, input hashes and anonymized numerical unit scores. The two raw logs stay with the study data. Use `scripts/compare.mjs` on two compatible adaptability logs to compare application decisions by scenario. The project contains no figures.

## Repository layout

- `src/` builds prompts, handles provider requests and validates and scores responses.
- `scripts/` contains data import, experiment, comparison, review and reporting commands.
- `configs/` holds run defaults.
- `results/` holds the score record. Git ignores raw run logs.
