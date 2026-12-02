"""Agent Skills (WS1.2) — domain expertise as on-demand SKILL.md packages.

Each ``skills/<id>/SKILL.md`` carries YAML frontmatter (``name``,
``description``, ``allowed-tools``, ``triggers``) plus markdown instructions.
Skill *discovery* — matching a query to a skill via its description/triggers —
replaces the coordinator's separate routing call. Load via
:mod:`skills.loader`.
"""
