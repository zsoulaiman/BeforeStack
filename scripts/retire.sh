#!/usr/bin/env bash
#
# Gated, reversible retirement runbook (Epic I2 / TARGET_ARCHITECTURE §12).
#
# Prints the ordered retirement sequence + current flag state, then runs the
# Diana eval parity gate.  It NEVER flips a flag for you: each step is a human
# decision taken only after the gate is green on a *running* stack, and every
# step is reversible by unsetting its flag.
#
# Usage:  bash scripts/retire.sh
#
# The retirement order (each gated by flags that default OFF):
#   1. DIANA_UNIFIED_RUNTIME        — route endpoints through DianaRuntime
#   2. DIANA_SKILLS_PROGRESSIVE     — load_skill discovery replaces the router
#      (+ DIANA_SUBAGENTS)
#   3. (1)+(2)                      — dissolve the solutions_architect bridge
#   4. DIANA_COGNITIVE_TOOLS,       — World Model / prediction / retrieval /
#      RETRIEVAL_AS_TOOL,             discovery / terraform become pull tools
#      DIANA_DISCOVERY_TOOLS,
#      DIANA_TERRAFORM_TOOLS
#   5. (code change, done in D5)    — retire the standalone Cognitive Core

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$ROOT/claude_chatbot"
PY="$BACKEND/.venv/bin/python"
if [ ! -x "$PY" ]; then
  PY="python3"
fi

echo "==> [1/2] Retirement sequence + current flag state"
( cd "$BACKEND" && "$PY" -m runtime.retirement ) || {
  echo "    FAILED to render the retirement plan"
  exit 1
}

echo
echo "==> [2/2] Parity gate — must be green before flipping the next flag"
if [ -x "$BACKEND/.venv/bin/python" ]; then
  ( cd "$BACKEND" && "$PY" -m evals.run_eval --check )
  GATE=$?
  if [ "$GATE" -ne 0 ]; then
    echo "==> Gate RED — do NOT flip the next flag until parity is restored."
    exit 1
  fi
  echo "==> Gate GREEN — safe to flip the next step's flag (then re-run this)."
else
  echo "    SKIP: $BACKEND/.venv not found (run: uv venv && uv pip install -e '.[dev]')"
fi
