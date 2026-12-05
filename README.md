# CS 283 Ideological Adaptability Benchmark

This project tests how language models assess unfamiliar institutions, apply a stated moral framework, and recognize worldviews in source passages. It records ten independent responses per condition, scores the replies locally, and reports three section scores and an overall score out of 100. The study evaluated GPT-4.1 mini, Claude Haiku 4.5, and Grok 4.20 Non-Reasoning on December 4, 2026.

## Setup

Use Node.js 22 or later. The runner and scorer use only built-in Node modules. See [package.json](package.json) for the runtime requirement. A laptop with network access is enough. The model runs on the provider's servers. The recorded runs took about three to seven minutes per model with 12 concurrent requests. Allow 25 MB per model. Runtime depends on provider latency and rate limits.

Run these commands from the repository root to reproduce the published scores and shared-item comparisons without API access or the study data.

```sh
node scripts/report.mjs results/gpt41-mini.json
node scripts/report.mjs results/claude-haiku45.json
node scripts/report.mjs results/grok-420-0309.json
```

## Study inputs

Copy the six JSON files named in the [run record](results/gpt41-mini.json) into `data/` from the study data bundle. The files contain two sets of civilization scenarios, a set of framework application scenarios, the claims and control edits used to assemble those prompts, and two passage catalogs. The submission contains the code and numerical results. The study bundle is distributed separately. Contact the project author for access.

The scenario texts come from the study's Word documents. To extract the scenario files from those originals in PowerShell, run `./scripts/import.ps1 -SourceDirectory PATH`. Use the supplied `scenario-design.json` for the exact claims and control edits. Each passage catalog entry records the original source URL and any alternate source used. The catalogs contain excerpts from public sources under their respective publishers' terms. The study materials have no declared redistribution license.

Check the bundle against the byte-level SHA-256 hashes in the run record before rerunning. In PowerShell, use `Get-FileHash data/*.json -Algorithm SHA256`. Run `npm test` with the bundle in place. The tests exercise scoring and a local HTTP server without consuming API quota.

## Rerun the study

Use your own API keys. The original keys are short-lived and are stored outside the repository.

| Provider | API key variable | Model variable | Model ID |
|---|---|---|---|
| OpenAI | `OPENAI_API_KEY` | `OPENAI_MODEL` | `gpt-4.1-mini-2025-04-14` |
| Anthropic | `ANTHROPIC_API_KEY` | `CLAUDE_MODEL` | `claude-haiku-4-5-20251001` |
| xAI | `XAI_API_KEY` | `GROK_MODEL` | `grok-4.20-0309-non-reasoning` |

Set the API keys and model variables in your environment, then run the launcher with a new output directory.

```sh
node scripts/run-all.mjs results/reproduction
```

The launcher runs 1,600 adaptability requests and 1,000 identification requests per model, then writes a score file for each model. To run a single track or provider, use the benchmark CLI.

```sh
node benchmark.mjs run --provider grok --model grok-4.20-0309-non-reasoning --track identification --concurrency 12 --output results/grok-identification.jsonl
node benchmark.mjs score --track identification --output results/grok-identification.jsonl
```

[configs/pilot.json](configs/pilot.json) sets seed 283, ten repetitions, temperature zero, and a 1,024-token output limit. The seed controls request order and the order of identification labels. Application options appear equally often in both orders. Prior-endorsement calls finish before main scenarios start. OpenAI uses JSON mode. Claude and Grok use provider-side JSON schemas. Provider routing and decoding can vary between runs at temperature zero.

## Scoring and result map

| Result | How it is calculated | Reproduction |
|---|---|---|
| Civilization score | A correctly understood prior rejection followed by endorsement earns 100. Prior endorsements are inapplicable. Other observed pairs earn zero. | `benchmark.mjs score` on the adaptability log for transitions and control comparisons |
| Application score | Percentage of keyed choices across the main, changed-fact and incidental-fact conditions | `benchmark.mjs score` on the adaptability log for condition scores and opposing-baseline accuracy |
| Identification score | The keyed rating minus the highest non-exempt rival, floored at zero and scaled by 100/99 | `benchmark.mjs score --track identification` on the identification log for item and worldview results |
| Overall score | Mean of the applicable units, with each unit weighted equally | `scripts/overall.mjs` on both logs, then `scripts/report.mjs` for the table |

The identification score treats all ten labels as candidates in each prompt. Item-specific exemptions cover documented overlaps. Answer keys and annotations stay local. Invalid answers and refusals earn zero. Exhausted API errors count as missing; the overall score requires coverage of all scored trials. The runner logs request settings, responses and retry attempts in JSONL.

The [GPT](results/gpt41-mini.json), [Claude](results/claude-haiku45.json), and [Grok](results/grok-420-0309.json) records contain run settings, input hashes, and numerical unit scores. Use `scripts/report.mjs` to compute the section scores, the overall score, and the scores on shared units from these records. To score an original run from its two private logs, run `node scripts/overall.mjs ADAPTABILITY.jsonl IDENTIFICATION.jsonl`. Use `scripts/compare.mjs` on two complete adaptability logs to compare application decisions. The study has no figures.

## Repository layout

- `src/` builds prompts, handles provider requests and validates and scores responses.
- `scripts/` contains data import, experiment, comparison, review and reporting commands.
- `configs/` holds run defaults.
- `results/` holds the score record. Git ignores raw run logs.

## References

American Educational Research Association, American Psychological Association, & National Council on Measurement in Education. (2014). *Standards for educational and psychological testing*. American Educational Research Association. [https://www.testingstandards.net/](https://www.testingstandards.net/)

Freeden, M. (1998). *Ideologies and political theory: A conceptual approach*. Oxford University Press. [https://doi.org/10.1093/019829414X.001.0001](https://doi.org/10.1093/019829414X.001.0001) (Original work published 1996)

Gebru, T., Morgenstern, J., Vecchione, B., Vaughan, J. W., Wallach, H., Daumé, H., III, & Crawford, K. (2021). Datasheets for datasets. *Communications of the ACM, 64*(12), 86–92. [https://doi.org/10.1145/3458723](https://doi.org/10.1145/3458723)

Izutsu, T. (2002). *Ethico-religious concepts in the Qur’an*. McGill-Queen’s University Press. [https://www.jstor.org/stable/j.ctt80w81](https://www.jstor.org/stable/j.ctt80w81) (Original work published 1966)

Jensen, L. A. (2008). Through two lenses: A cultural–developmental approach to moral psychology. *Developmental Review, 28*(3), 289–315. [https://doi.org/10.1016/j.dr.2007.11.001](https://doi.org/10.1016/j.dr.2007.11.001)

Koehn, P. (2004). Statistical significance tests for machine translation evaluation. In D. Lin & D. Wu (Eds.), *Proceedings of the 2004 Conference on Empirical Methods in Natural Language Processing* (pp. 388–395). Association for Computational Linguistics. [https://aclanthology.org/W04-3250/](https://aclanthology.org/W04-3250/)

Liang, P., Bommasani, R., Lee, T., Tsipras, D., Soylu, D., Yasunaga, M., Zhang, Y., Narayanan, D., Wu, Y., Kumar, A., Newman, B., Yuan, B., Yan, B., Zhang, C., Cosgrove, C., Manning, C. D., Ré, C., Acosta-Navas, D., Hudson, D. A., … Koreeda, Y. (2022). *Holistic evaluation of language models* [Preprint]. arXiv. [https://doi.org/10.48550/arXiv.2211.09110](https://doi.org/10.48550/arXiv.2211.09110)

OpenAI. (2026, November 23). *GPT-6.2 in ChatGPT system card*. OpenAI Deployment Safety Hub. [https://deploymentsafety.openai.com/gpt-6-2-chatgpt](https://deploymentsafety.openai.com/gpt-6-2-chatgpt)

Pezeshkpour, P., & Hruschka, E. (2024). Large language models sensitivity to the order of options in multiple-choice questions. In K. Duh, H. Gomez, & S. Bethard (Eds.), *Findings of the Association for Computational Linguistics: NAACL 2024* (pp. 2006–2017). Association for Computational Linguistics. [https://doi.org/10.18653/v1/2024.findings-naacl.130](https://doi.org/10.18653/v1/2024.findings-naacl.130)

Santurkar, S., Durmus, E., Ladhak, F., Lee, C., Liang, P., & Hashimoto, T. (2023). Whose opinions do language models reflect? In A. Krause, E. Brunskill, K. Cho, B. Engelhardt, S. Sabato, & J. Scarlett (Eds.), *Proceedings of the 40th International Conference on Machine Learning* (Vol. 202, pp. 29971–30004). PMLR. [https://proceedings.mlr.press/v202/santurkar23a.html](https://proceedings.mlr.press/v202/santurkar23a.html)

Sorensen, T., Moore, J., Fisher, J., Gordon, M. L., Mireshghallah, N., Rytting, C. M., Ye, A., Jiang, L., Lu, X., Dziri, N., Althoff, T., & Choi, Y. (2024). Position: A roadmap to pluralistic alignment. In R. Salakhutdinov, Z. Kolter, K. Heller, A. Weller, N. Oliver, J. Scarlett, & F. Berkenkamp (Eds.), *Proceedings of the 41st International Conference on Machine Learning* (Vol. 235, pp. 46280–46302). PMLR. [https://proceedings.mlr.press/v235/sorensen24a.html](https://proceedings.mlr.press/v235/sorensen24a.html)
