"""Skill registry + discovery (WS1.2).

Loads ``skills/<id>/SKILL.md`` (YAML frontmatter + markdown body) and provides
**skill discovery** — the matcher that replaces the coordinator's routing call.

* In production, the model reads each skill's ``description`` (written as a
  trigger condition) and picks the skill(s) to engage.
* The deterministic ``discover()`` here scores skills by their ``triggers``
  keyword list — free, reproducible, and used by CI + the eval gate. It mirrors
  the legacy heuristic router so routing accuracy is preserved at parity.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import yaml

logger = logging.getLogger("skills.loader")

_SKILLS_DIR = Path(__file__).resolve().parent


@dataclass
class Skill:
    id: str
    title: str
    description: str
    category: str = "specialist"
    allowed_tools: List[str] = field(default_factory=list)
    triggers: List[str] = field(default_factory=list)
    body: str = ""
    path: Optional[str] = None
    mode: Optional[str] = None  # B3: parent task-tree mode (operations/design/qa/terraform)


# ---------------------------------------------------------------------------
# B3 — Task tree: four top-level modes, each revealing sub-skills on load.
#
# The tree is an *additive* organisational layer over the canonical leaf
# skills: ``ids()``/``all()``/``discover()`` keep operating on the leaf skills
# exactly as before (so skill-discovery eval parity is preserved), while
# ``modes()`` / ``open_mode()`` / ``load()`` expose the two-level structure that
# the unified runtime's ``load_skill`` tool (B2) walks for progressive
# disclosure. Sub-skills marked ``planned`` declare their intended tools/scope;
# their deep capability lands in later epics (C retrieval, F proposal, G IaC).
# ---------------------------------------------------------------------------


@dataclass
class SubSkill:
    id: str
    title: str
    description: str
    mode: str
    allowed_tools: List[str] = field(default_factory=list)
    retrieval_scope: Optional[str] = None
    status: str = "active"  # active | planned
    leaf: Optional[str] = None  # canonical leaf skill id this resolves to

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "title": self.title,
            "description": self.description,
            "mode": self.mode,
            "allowed_tools": list(self.allowed_tools),
            "retrieval_scope": self.retrieval_scope,
            "status": self.status,
            "leaf": self.leaf,
        }


@dataclass
class Mode:
    id: str
    title: str
    description: str
    retrieval_scope: str
    sub_skills: List[SubSkill] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "title": self.title,
            "description": self.description,
            "retrieval_scope": self.retrieval_scope,
            "sub_skills": [s.to_dict() for s in self.sub_skills],
        }


@dataclass
class LoadResult:
    """What ``load()`` returns for a ``load_skill`` call (B2)."""

    kind: str  # "mode" | "skill" | "unknown"
    id: str
    title: str = ""
    description: str = ""
    sub_skills: List[SubSkill] = field(default_factory=list)  # when kind == mode
    register_tools: List[str] = field(default_factory=list)  # when kind == skill
    retrieval_scope: Optional[str] = None
    status: str = "active"
    instructions: str = ""


# Declarative tree. Operations sub-skills inherit title/description/tools from
# their canonical leaf SKILL.md; design/qa/terraform add the new modes.
_MODE_TREE_SPEC: Dict[str, Dict[str, Any]] = {
    "operations": {
        "title": "Operations",
        "description": (
            "Live cloud operations across an existing estate: cost/FinOps, "
            "reliability/SRE, network, security, compliance and the developer "
            "platform. Open this for production health, spend, posture and "
            "incident work."
        ),
        "retrieval_scope": "runbooks",
        "subs": [
            {"id": "finops", "leaf": "finops"},
            {"id": "sre", "leaf": "sre"},
            {"id": "network", "leaf": "network"},
            {"id": "security", "leaf": "security"},
            {"id": "compliance", "leaf": "compliance"},
            {"id": "platform_eng", "leaf": "platform_eng"},
        ],
    },
    "design": {
        "title": "Design",
        "description": (
            "Design and reason about target-state cloud architecture: the "
            "Designer canvas, RFP analysis and proposal generation. Open this "
            "for 'design', 'architecture', 'diagram', 'migrate', 'blueprint'."
        ),
        "retrieval_scope": "design_corpus",
        "subs": [
            {
                "id": "canvas",
                "leaf": "solutions_architect",
                "title": "Architecture Canvas",
                "description": (
                    "Design/modify the architecture on the Designer canvas — "
                    "add/connect services, generate diagrams, well-architected "
                    "reviews, migration and what-if analysis."
                ),
                # Canvas uses Diana's native design tools, which are always-on
                # base tools — no extra registration needed.
                "allowed_tools": [],
            },
            {
                "id": "rfp",
                "title": "RFP Analysis",
                "description": (
                    "Analyse an RFP/requirements document and extract the "
                    "architecture-relevant constraints and questions."
                ),
                "allowed_tools": ["search_documents"],
                "status": "planned",
            },
            {
                "id": "proposal",
                "title": "Proposal Generation",
                "description": (
                    "Generate a client-ready proposal document from the "
                    "designed architecture (Epic F)."
                ),
                "allowed_tools": [],
                "status": "planned",
            },
        ],
    },
    "qa": {
        "title": "Q&A",
        "description": (
            "Answer cloud questions from grounded sources: the internal "
            "knowledge bank, live web search and general cloud facts. Open this "
            "for 'how does', 'what is', documentation and pricing lookups."
        ),
        "retrieval_scope": "knowledge_bank",
        "subs": [
            {
                "id": "knowledge_bank",
                "title": "Knowledge Bank",
                "description": "Search the internal presales/architecture knowledge base.",
                "allowed_tools": ["search_documents"],
            },
            {
                "id": "web",
                "title": "Web Search",
                "description": "Search the live web for current cloud docs, pricing and features.",
                "allowed_tools": ["search_web"],
            },
            {
                "id": "cloud_facts",
                "title": "Cloud Facts",
                "description": "Answer general GCP/AWS/Azure service facts and naming.",
                "allowed_tools": ["search_web", "query_cloud_icons"],
            },
        ],
    },
    "terraform": {
        "title": "Terraform",
        "description": (
            "Infrastructure-as-Code for the designed architecture: generate "
            "Terraform/OpenTofu from the World Model, validate/plan, detect "
            "drift, and (opt-in) estimate cost + scan security (Epic G). Open "
            "this for 'terraform', 'HCL', 'IaC', 'plan', 'drift'."
        ),
        "retrieval_scope": "iac_docs",
        # All three are ACTIVE and back the single op-dispatched `terraform`
        # tool (leaf SKILL.md `terraform`); the tool itself is advertised when
        # DIANA_TERRAFORM_TOOLS is on. They inherit allowed-tools from the leaf.
        "subs": [
            {
                "id": "tf_generate",
                "leaf": "terraform",
                "title": "Generate Terraform",
                "description": "Generate a multi-cloud Terraform/OpenTofu .tf set from the designed architecture.",
            },
            {
                "id": "tf_validate_plan",
                "leaf": "terraform",
                "title": "Validate & Plan",
                "description": "Validate generated HCL, produce a plan summary, and (opt-in) cost + security results.",
            },
            {
                "id": "tf_drift",
                "leaf": "terraform",
                "title": "Drift Detection",
                "description": "Compare the World Model against an existing .tf set and report drift.",
            },
        ],
    },
}


def _parse_skill_md(text: str) -> Tuple[Dict[str, Any], str]:
    """Split a SKILL.md into (frontmatter dict, markdown body)."""
    if text.lstrip().startswith("---"):
        # Tolerate a leading blank line before the first '---'.
        stripped = text.lstrip("\n")
        parts = stripped.split("---", 2)
        if len(parts) >= 3:
            meta = yaml.safe_load(parts[1]) or {}
            return (meta if isinstance(meta, dict) else {}), parts[2].lstrip("\n")
    return {}, text


def _load_skill(skill_md: Path) -> Optional[Skill]:
    try:
        meta, body = _parse_skill_md(skill_md.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        logger.warning("failed to load skill %s: %s", skill_md, exc)
        return None
    name = str(meta.get("name") or skill_md.parent.name)
    tools = meta.get("allowed-tools") or meta.get("allowed_tools") or []
    return Skill(
        id=name,
        title=str(meta.get("title") or name),
        description=str(meta.get("description") or "").strip(),
        category=str(meta.get("category") or "specialist"),
        allowed_tools=[str(t) for t in tools],
        triggers=[
            str(t).lower() for t in (meta.get("triggers") or []) if str(t).strip()
        ],
        body=body,
        path=str(skill_md),
    )


class SkillRegistry:
    """Discovers + holds the SKILL.md skills; provides query→skill discovery."""

    def __init__(self, skills_dir: Optional[Path] = None):
        self._dir = Path(skills_dir) if skills_dir else _SKILLS_DIR
        self._skills: Dict[str, Skill] = {}
        self._modes: Dict[str, Mode] = {}
        self._sub_by_key: Dict[str, SubSkill] = {}
        self._load_all()
        self._build_tree()

    def _load_all(self) -> None:
        if not self._dir.exists():
            return
        for sub in sorted(self._dir.iterdir()):
            if not sub.is_dir():
                continue
            md = sub / "SKILL.md"
            if md.exists():
                skill = _load_skill(md)
                if skill:
                    self._skills[skill.id] = skill

    def all(self) -> List[Skill]:
        return list(self._skills.values())

    def ids(self) -> List[str]:
        return list(self._skills.keys())

    def get(self, skill_id: str) -> Optional[Skill]:
        return self._skills.get(skill_id)

    def catalog(self) -> List[Dict[str, Any]]:
        """Name + description + tools, for LLM-driven skill discovery."""
        return [
            {
                "id": s.id,
                "title": s.title,
                "description": s.description,
                "category": s.category,
                "allowed_tools": s.allowed_tools,
            }
            for s in self._skills.values()
        ]

    def discover(self, query: str, *, max_skills: int = 4) -> List[str]:
        """Deterministic keyword discovery (mirrors the heuristic router).

        Returns skill ids whose triggers match the query, ranked by hit count
        and capped at ``max_skills``. An empty list means out-of-scope (the
        runtime should ask a clarifying question).
        """
        msg = (query or "").lower()
        scored: List[Tuple[str, int]] = []
        for skill in self._skills.values():
            hits = sum(1 for kw in skill.triggers if kw in msg)
            if hits:
                scored.append((skill.id, hits))
        scored.sort(key=lambda pair: pair[1], reverse=True)
        return [sid for sid, _ in scored[:max_skills]]

    # ------------------------------------------------------------------
    # B3 — Task tree (additive layer over the leaf skills above)
    # ------------------------------------------------------------------

    def _build_tree(self) -> None:
        """Construct the 4-mode tree, inheriting leaf metadata where present."""
        self._modes = {}
        self._sub_by_key = {}
        for mode_id, spec in _MODE_TREE_SPEC.items():
            subs: List[SubSkill] = []
            for raw in spec["subs"]:
                leaf_id = raw.get("leaf")
                leaf = self._skills.get(leaf_id) if leaf_id else None
                sub = SubSkill(
                    id=str(raw["id"]),
                    title=str(raw.get("title") or (leaf.title if leaf else raw["id"])),
                    description=str(
                        raw.get("description") or (leaf.description if leaf else "")
                    ),
                    mode=mode_id,
                    allowed_tools=[
                        str(t)
                        for t in (
                            raw["allowed_tools"]
                            if "allowed_tools" in raw
                            else (leaf.allowed_tools if leaf else [])
                        )
                    ],
                    retrieval_scope=str(spec["retrieval_scope"]),
                    status=str(raw.get("status") or "active"),
                    leaf=leaf_id,
                )
                subs.append(sub)
                # Index by sub id AND by the canonical leaf id (alias support).
                self._sub_by_key[sub.id] = sub
                if leaf_id:
                    self._sub_by_key[leaf_id] = sub
                    if leaf is not None:
                        leaf.mode = mode_id
            self._modes[mode_id] = Mode(
                id=mode_id,
                title=str(spec["title"]),
                description=str(spec["description"]),
                retrieval_scope=str(spec["retrieval_scope"]),
                sub_skills=subs,
            )

    def modes(self) -> List[Mode]:
        return list(self._modes.values())

    def mode_ids(self) -> List[str]:
        return list(self._modes.keys())

    def mode(self, mode_id: str) -> Optional[Mode]:
        return self._modes.get(mode_id)

    def is_mode(self, skill_id: str) -> bool:
        return skill_id in self._modes

    def sub_skill(self, skill_id: str) -> Optional[SubSkill]:
        """Resolve a sub-skill by its id or by a canonical leaf id (alias)."""
        return self._sub_by_key.get(skill_id)

    def tree(self) -> List[Dict[str, Any]]:
        """The full two-level structure (modes -> sub-skills) as plain data."""
        return [m.to_dict() for m in self._modes.values()]

    def open_mode(self, mode_id: str) -> Optional[Mode]:
        """First load: open a top-level mode, surfacing only its sub-skills."""
        return self._modes.get(mode_id)

    def load(self, skill_id: str) -> LoadResult:
        """Resolve a ``load_skill`` argument into a mode-open or skill-load (B2).

        * A mode id opens the mode and lists its sub-skills.
        * A sub-skill id (or canonical leaf id) registers that skill's tools and
          opens its retrieval scope.
        * Anything else is unknown.
        """
        if skill_id in self._modes:
            m = self._modes[skill_id]
            return LoadResult(
                kind="mode",
                id=m.id,
                title=m.title,
                description=m.description,
                sub_skills=list(m.sub_skills),
                retrieval_scope=m.retrieval_scope,
            )
        sub = self._sub_by_key.get(skill_id)
        if sub is not None:
            leaf = self._skills.get(sub.leaf) if sub.leaf else None
            return LoadResult(
                kind="skill",
                id=sub.id,
                title=sub.title,
                description=sub.description,
                register_tools=list(sub.allowed_tools),
                retrieval_scope=sub.retrieval_scope,
                status=sub.status,
                instructions=(leaf.body if leaf else ""),
            )
        return LoadResult(kind="unknown", id=skill_id)


# Process-wide singleton (cheap to build; reads 7 small files).
registry = SkillRegistry()


def reset_registry() -> None:
    """Test hook — rebuild the singleton."""
    global registry
    registry = SkillRegistry()
