"""WS1.2 — Agent Skills registry + discovery tests (offline)."""

from __future__ import annotations

from skills.loader import SkillRegistry

EXPECTED_IDS = {
    "finops",
    "sre",
    "network",
    "security",
    "compliance",
    "platform_eng",
    "solutions_architect",
    "terraform",
}


def test_all_leaf_skills_load():
    reg = SkillRegistry()
    assert set(reg.ids()) == EXPECTED_IDS


def test_skill_frontmatter_is_populated():
    reg = SkillRegistry()
    for skill in reg.all():
        assert skill.description, f"{skill.id} missing description"
        assert skill.triggers, f"{skill.id} missing triggers"
        assert skill.body.strip(), f"{skill.id} missing instructions body"
        # All but the Solutions Architect (which reuses Diana's loop) list tools.
        if skill.id != "solutions_architect":
            assert skill.allowed_tools, f"{skill.id} missing allowed-tools"


def test_discovery_picks_right_skill():
    reg = SkillRegistry()
    assert "finops" in reg.discover("What did we spend on BigQuery last month?")
    assert "sre" in reg.discover("Why is our GKE pod CPU spiking?")
    assert "network" in reg.discover("Is the load balancer dropping TLS sessions?")
    assert "security" in reg.discover("Are there any over-privileged IAM bindings?")
    assert "compliance" in reg.discover("How do I evidence SOC 2 CC6.1?")
    assert "platform_eng" in reg.discover(
        "Bootstrap a new service from the golden path"
    )
    assert "solutions_architect" in reg.discover("Design a multi-region architecture")
    # Out-of-scope -> no skill (runtime would clarify).
    assert reg.discover("Tell me a joke") == []


def test_discovery_matches_golden_set_at_parity():
    from evals import metrics
    from evals.schema import load_routing_cases

    reg = SkillRegistry()
    cases = load_routing_cases()
    assert cases, "golden routing set should be non-empty"
    accuracy = metrics.mean(
        (
            1.0
            if metrics.routing_passed(c.expected, reg.discover(c.query), c.mode)
            else 0.0
        )
        for c in cases
    )
    # Skill discovery must be at least as accurate as the legacy coordinator.
    assert accuracy >= 0.9, f"skill discovery accuracy {accuracy} below parity"


# --- B3: task tree (additive layer) -----------------------------------------


def test_tree_has_four_top_level_modes():
    reg = SkillRegistry()
    assert set(reg.mode_ids()) == {"operations", "design", "qa", "terraform"}


def test_operations_mode_holds_the_six_ops_specialists():
    reg = SkillRegistry()
    ops = reg.mode("operations")
    assert ops is not None
    sub_ids = {s.id for s in ops.sub_skills}
    assert sub_ids == {
        "finops",
        "sre",
        "network",
        "security",
        "compliance",
        "platform_eng",
    }
    # Operations sub-skills inherit their tools from the leaf SKILL.md.
    finops = next(s for s in ops.sub_skills if s.id == "finops")
    assert finops.allowed_tools, "operations sub-skills should inherit leaf tools"


def test_design_mode_canvas_resolves_to_solutions_architect_leaf():
    reg = SkillRegistry()
    design = reg.mode("design")
    assert design is not None
    sub_ids = {s.id for s in design.sub_skills}
    assert {"canvas", "rfp", "proposal"} == sub_ids
    canvas = reg.sub_skill("canvas")
    assert canvas is not None and canvas.leaf == "solutions_architect"
    # Alias: the canonical leaf id resolves to the same sub-skill.
    assert reg.sub_skill("solutions_architect") is canvas


def test_terraform_mode_subs_are_active_and_back_the_terraform_tool():
    reg = SkillRegistry()
    tf = reg.mode("terraform")
    assert tf is not None
    assert {s.id for s in tf.sub_skills} == {"tf_generate", "tf_validate_plan", "tf_drift"}
    for s in tf.sub_skills:
        assert s.status == "active", f"{s.id} should be active"
        assert s.leaf == "terraform"
        assert "terraform" in s.allowed_tools, f"{s.id} should inherit the terraform tool"
    # The leaf SKILL.md carries its parent mode.
    assert reg.get("terraform").mode == "terraform"


def test_discovery_picks_terraform_for_iac_queries():
    reg = SkillRegistry()
    assert "terraform" in reg.discover("Generate Terraform HCL for this design")
    assert "terraform" in reg.discover("Check my infrastructure for drift")


def test_open_mode_surfaces_only_that_modes_sub_skills():
    reg = SkillRegistry()
    qa = reg.open_mode("qa")
    assert qa is not None
    assert {s.id for s in qa.sub_skills} == {"knowledge_bank", "web", "cloud_facts"}


def test_load_resolves_modes_skills_and_unknowns():
    reg = SkillRegistry()
    # mode open
    res_mode = reg.load("operations")
    assert res_mode.kind == "mode" and len(res_mode.sub_skills) == 6
    # leaf skill load registers its tools + opens its retrieval scope
    res_skill = reg.load("finops")
    assert res_skill.kind == "skill"
    assert res_skill.register_tools  # gcp.billing etc.
    assert res_skill.retrieval_scope == "runbooks"
    # terraform sub-skills are ACTIVE and back the op-dispatched `terraform` tool
    res_tf = reg.load("tf_generate")
    assert res_tf.kind == "skill" and res_tf.status == "active"
    assert "terraform" in res_tf.register_tools  # inherited from the leaf
    assert res_tf.instructions.strip()           # leaf SKILL.md body
    # design.rfp/proposal remain planned placeholders (Epic F deferred)
    assert reg.load("rfp").status == "planned"
    # unknown
    assert reg.load("does_not_exist").kind == "unknown"


def test_leaf_skills_carry_their_mode():
    reg = SkillRegistry()
    assert reg.get("finops").mode == "operations"
    assert reg.get("solutions_architect").mode == "design"


def test_tree_serialises_to_two_levels():
    reg = SkillRegistry()
    tree = reg.tree()
    assert len(tree) == 4
    for mode in tree:
        assert "sub_skills" in mode and isinstance(mode["sub_skills"], list)
