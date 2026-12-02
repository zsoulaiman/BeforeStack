"""Storage repositories — swappable persistence backends (WS0.1).

Currently houses the per-session architecture-state repository
(``repositories.architecture_state``), which abstracts the on-disk vs
shared-DB backend so the platform can scale horizontally.
"""
