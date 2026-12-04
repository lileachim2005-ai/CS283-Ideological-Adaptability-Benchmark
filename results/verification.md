# Verification

`npm test` runs parser, scoring, scheduling and provider-adapter checks, plus a full adaptability run against a local HTTP fixture. The tests require the study inputs described in the README.

The recorded OpenAI run returned 2,600 valid responses across both tracks. The unit scores and settings are in `gpt41-mini.json`. Run `node scripts/report.mjs results/gpt41-mini.json` to reconstruct the results table.
