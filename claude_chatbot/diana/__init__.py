"""DIANA package — runtime-native cognitive tools.

The standalone Cognitive Core (the multi-hop ``DianaReasoningEngine``, the
``DianaPlanner`` and the ``DianaCognitiveCore`` orchestrator) was retired in the
convergence (Epic D5). Its capabilities are now **on-demand tools** in
``diana.tools_runtime`` (wired into the unified runtime), and the cost /
availability predictors in ``diana.learning_engine`` are wrapped by those tools.

This package no longer eagerly imports the engines — import submodules directly,
e.g. ``from diana.tools_runtime import execute_predict``.
"""
