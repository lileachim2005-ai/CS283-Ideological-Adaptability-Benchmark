# Verification

The three recorded runs yielded 7,800 valid responses. The numerical records in this directory reproduce the section scores, composite scores, and shared-unit comparison via `scripts/report.mjs`.

With the study inputs in place, `npm test` checks prompt scheduling, scoring, and the provider adapters. It also runs the full adaptability schedule against a local HTTP server. The tests use no provider credentials.
