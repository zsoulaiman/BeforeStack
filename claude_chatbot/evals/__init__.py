"""Diana answer-quality eval harness (WS0.4).

The 28 boot/route tests prove the system *starts and routes*; they say
nothing about *answer quality*.  This package adds a golden eval set with
scored expectations so every Phase 1/2 change can be proven non-regressive
before an old path is retired.

Suites (each independently skippable):

* **routing** — does the coordinator pick the right specialist(s)?  Runs
  fully offline against the deterministic heuristic router, so it produces a
  real baseline *today* with no API key.
* **retrieval** — recall@k / failure-rate over a golden query set (requires a
  live GraphRAG retriever; skipped otherwise).
* **judge** — LLM-as-judge answer scoring against a rubric (requires
  ``ANTHROPIC_API_KEY``; skipped otherwise).

Run it:  ``python -m evals.run_eval``  (see ``evals/README.md``).
"""
