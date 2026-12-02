# Diana eval harness (WS0.4)

The answer-quality gate. The existing 28 tests prove the system boots and
routes; this harness measures whether Diana picks the right specialist,
retrieves the right context, and (later) answers well — so every Phase 1/2
change can be proven non-regressive before an old path is deleted.

## Run it

```bash
cd claude_chatbot
.venv/bin/python -m evals.run_eval                  # print scorecard + write baselines/latest.json
.venv/bin/python -m evals.run_eval --update-baseline  # record the current scores as the baseline
.venv/bin/python -m evals.run_eval --check          # exit 1 on regression beyond --tolerance (CI gate)
```

`scripts/verify.sh` runs `--check` as a non-blocking informational step until a
baseline is recorded; record one with `--update-baseline` to arm the gate.

## Suites

| Suite | Measures | Runs when |
|-------|----------|-----------|
| `routing` | specialist-selection accuracy + micro precision/recall/F1 | always (offline heuristic router; deterministic, free) |
| `skill_discovery` | SKILL.md registry discovery vs the golden routing set | always (deterministic trigger match) |
| `retrieval` | recall@k, failure-rate | a live GraphRAG retriever + golden cases exist (else skipped) |
| `judge` | LLM-as-judge answer quality (`quality`, `pass_rate`, `failure_rate`) | **opt-in:** `EVAL_RUN_JUDGE=1` **and** `ANTHROPIC_API_KEY` set (else skipped) |

By default the routing suite uses the **heuristic** router for a reproducible,
zero-cost baseline. Set `EVAL_ROUTING_USE_LLM=1` (with a key) to score the
production LLM router instead.

### Judge suite (answer quality)

The judge scores **recorded answers** (`datasets/judge.jsonl`) against a per-case
rubric, so the only source of variability is the judge model itself — making the
suite reproducible. Recorded answers act as a **quality floor**: if a prompt or
model change degrades them, the `quality`/`pass_rate` metrics drop and `--check`
fails (once a baseline is recorded with the judge armed).

It is **opt-in** to keep the default CI run free and deterministic — it runs only
when both are set:

```bash
EVAL_RUN_JUDGE=1 ANTHROPIC_API_KEY=... python -m evals.run_eval
EVAL_RUN_JUDGE=1 ANTHROPIC_API_KEY=... python -m evals.run_eval --update-baseline  # arm the quality gate
```

- `EVAL_JUDGE_MODEL` — override the judge model (defaults to the FAST tier).
- `EVAL_JUDGE_PASS_THRESHOLD` — per-case pass score (default `0.7`).

## Datasets

- `datasets/routing.jsonl` — `{id, query, expected[], mode}` golden routing cases.
- `datasets/retrieval.jsonl` — `{id, query, relevant[], k}`; populate with real
  corpus ids before Phase 2 (WS2.x).
- `datasets/judge.jsonl` — `{id, question, answer, rubric}` recorded known-good
  answers scored against a rubric (the answer-quality floor).

## Baselines

- `baselines/baseline.json` — the recorded reference scores (`--update-baseline`).
- `baselines/latest.json` — overwritten every run.

`--check` fails only when a higher-is-better metric drops (or `failure_rate`
rises) by more than `--tolerance` (default 0.02). `*.n` / `*.router` are
informational and never gate.

## Extending

- Add routing cases: append a line to `datasets/routing.jsonl`.
- Add a new suite: write a `run_<x>_suite(...) -> SuiteResult` in `runners.py`
  and include it in `run_eval.build_scorecard()`.
- Wire real answers into the judge once the unified runtime (WS1.1) can produce
  end-to-end answers offline-or-recorded for scoring.
