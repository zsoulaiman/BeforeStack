"""Core shared runtime for the backend.

Holds singletons and dependencies that both ``main.py`` and the extracted
domain routers need (e.g. the database handle).  Created during the
architecture overhaul (plan ``architecture-overhaul-21e4fe``) so routers do
not have to reach back into ``main``.
"""
