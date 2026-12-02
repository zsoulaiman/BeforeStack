"""
Mental Model Extractor for Diana
Analyzes conversations to extract signals and update client mental models.
"""

import re
from typing import Dict, List, Optional

# Signal patterns for extraction
SIGNAL_PATTERNS = {
    # Persona signals
    "role_exec": [
        r"(?i)\b(ceo|cfo|cto|cio|vp|director|head of|chief)\b",
        r"(?i)\b(executive|leadership|board|c-suite)\b",
    ],
    "role_engineering": [
        r"(?i)\b(engineer|developer|architect|devops|sre|platform)\b",
        r"(?i)\b(technical|code|programming|infrastructure)\b",
    ],
    "role_product": [r"(?i)\b(product manager|product owner|pm|scrum master)\b"],
    "role_security": [r"(?i)\b(security|infosec|ciso|compliance officer)\b"],
    # Maturity signals
    "low_devops": [
        r"(?i)\b(no sre|no devops|manual deploy|no ci.?cd|no automation)\b",
        r"(?i)\b(don't have.*team|small team|just me|one person)\b",
        r"(?i)\b(new to.*cloud|first time|learning|beginner)\b",
    ],
    "high_devops": [
        r"(?i)\b(kubernetes|k8s|terraform|ansible|gitops)\b",
        r"(?i)\b(ci.?cd|pipeline|automated|devops team|platform team)\b",
    ],
    "low_cloud": [
        r"(?i)\b(on.?prem|data center|legacy|mainframe|no cloud)\b",
        r"(?i)\b(first cloud|migrating|new to cloud)\b",
    ],
    "high_cloud": [
        r"(?i)\b(multi.?cloud|cloud.?native|serverless|microservices)\b",
        r"(?i)\b(already.*gcp|already.*aws|already.*azure)\b",
    ],
    # Decision psychology signals
    "cost_sensitive": [
        r"(?i)\b(budget|cost|price|expensive|cheap|afford|spend)\b",
        r"(?i)\b(limited funds|tight budget|cost.?effective)\b",
    ],
    "risk_averse": [
        r"(?i)\b(risk|safe|stable|reliable|proven|enterprise.?grade)\b",
        r"(?i)\b(can't fail|mission.?critical|no downtime)\b",
    ],
    "speed_focused": [
        r"(?i)\b(fast|quick|asap|urgent|deadline|timeline|hurry)\b",
        r"(?i)\b(need.*soon|need.*quickly|time.?sensitive)\b",
    ],
    "compliance_focused": [
        r"(?i)\b(compliance|gdpr|hipaa|pci|sox|iso|audit)\b",
        r"(?i)\b(regulation|regulatory|legal|data.?residency)\b",
    ],
    # Communication style signals
    "non_technical": [
        r"(?i)\b(explain.*simple|what does.*mean|not sure what)\b",
        r"(?i)\b(in plain|layman|non.?technical|business terms)\b",
    ],
    "technical": [
        r"(?i)\b(api|sdk|latency|throughput|rps|qps)\b",
        r"(?i)\b(vpc|subnet|cidr|iam|rbac|mtls)\b",
    ],
    "anxious": [
        r"(?i)\b(worried|concern|nervous|scared|afraid|unsure)\b",
        r"(?i)\b(what if|might fail|could go wrong)\b",
    ],
    "skeptical": [
        r"(?i)\b(prove|evidence|benchmark|comparison|why.*better)\b",
        r"(?i)\b(not convinced|doubt|skeptic|show me)\b",
    ],
    # Constraint signals
    "time_pressure_high": [
        r"(?i)\b(asap|urgent|immediately|this week|deadline)\b",
        r"(?i)\b(demo.*soon|launch.*soon|go.?live.*soon)\b",
    ],
    "regions": [
        r"(?i)\b(europe|eu|gdpr|middle.?east|us|asia|apac)\b",
        r"(?i)\b(region|data.?residency|local.*data)\b",
    ],
    # Knowledge state signals
    "current_stack": [
        r"(?i)\b(currently using|we use|running on|hosted on)\b",
        r"(?i)\b(our stack|tech stack|infrastructure)\b",
    ],
    "pain_points": [
        r"(?i)\b(problem|issue|struggle|pain|challenge|difficult)\b",
        r"(?i)\b(doesn't work|broken|slow|expensive|manual)\b",
    ],
}

# Inference mappings
INFERENCES = {
    "role_exec": ("persona.role", "exec", 0.8),
    "role_engineering": ("persona.role", "engineering", 0.8),
    "role_product": ("persona.role", "product", 0.8),
    "role_security": ("persona.role", "security", 0.8),
    "low_devops": ("org_maturity.devops_maturity", "low", 0.75),
    "high_devops": ("org_maturity.devops_maturity", "high", 0.75),
    "low_cloud": ("org_maturity.cloud_maturity", "low", 0.75),
    "high_cloud": ("org_maturity.cloud_maturity", "high", 0.75),
    "cost_sensitive": ("decision_psychology.primary_driver", "cost", 0.7),
    "risk_averse": ("decision_psychology.risk_posture", "risk_averse", 0.7),
    "speed_focused": ("decision_psychology.primary_driver", "speed", 0.7),
    "compliance_focused": ("constraints.compliance_pressure", "high", 0.8),
    "non_technical": ("communication.language_level", "non-technical", 0.75),
    "technical": ("communication.language_level", "technical", 0.75),
    "anxious": ("communication.style", "anxious", 0.7),
    "skeptical": ("communication.style", "skeptical", 0.7),
    "time_pressure_high": ("constraints.time_pressure", "high", 0.8),
}


class MentalModelExtractor:
    """Extracts signals from conversations to update client mental models"""

    def __init__(self, db_instance=None):
        self.db = db_instance

    def extract_signals(self, text: str) -> List[Dict]:
        """Extract all signals from a piece of text"""
        signals = []

        for signal_name, patterns in SIGNAL_PATTERNS.items():
            for pattern in patterns:
                matches = re.findall(pattern, text)
                if matches:
                    signals.append(
                        {
                            "signal_type": signal_name,
                            "matches": matches,
                            "text_snippet": text[:200],
                        }
                    )
                    break  # Only need one match per signal type

        return signals

    def signals_to_inferences(self, signals: List[Dict]) -> List[Dict]:
        """Convert signals to mental model inferences"""
        inferences = []

        for signal in signals:
            signal_type = signal["signal_type"]
            if signal_type in INFERENCES:
                field, value, confidence = INFERENCES[signal_type]
                inferences.append(
                    {
                        "signal": f"Detected: {signal['matches']}",
                        "field": field,
                        "value": value,
                        "confidence": confidence,
                        "source": "chat",
                    }
                )

        return inferences

    def analyze_message(self, message: str, role: str = "user") -> List[Dict]:
        """Analyze a single message and return inferences"""
        # Only analyze user messages for mental model
        if role != "user":
            return []

        signals = self.extract_signals(message)
        inferences = self.signals_to_inferences(signals)
        return inferences

    def analyze_conversation(self, messages: List[Dict]) -> List[Dict]:
        """Analyze a full conversation and return all inferences"""
        all_inferences = []

        for msg in messages:
            role = msg.get("role", "user")
            content = msg.get("content", "")

            inferences = self.analyze_message(content, role)
            all_inferences.extend(inferences)

        # Deduplicate by field (keep highest confidence)
        deduped = {}
        for inf in all_inferences:
            field = inf["field"]
            if field not in deduped or inf["confidence"] > deduped[field]["confidence"]:
                deduped[field] = inf

        return list(deduped.values())

    def update_mental_model_from_message(
        self,
        client_id: str,
        user_email: str,
        message: str,
        platform: str = "custom_platform",
    ) -> Optional[Dict]:
        """Analyze a message and update the mental model if signals found"""
        if not self.db:
            return None

        inferences = self.analyze_message(message, "user")

        if not inferences:
            return None

        # Ensure mental model exists
        existing = self.db.get_mental_model(client_id, user_email, platform)
        if not existing:
            self.db.create_mental_model(client_id, user_email, platform=platform)

        # Apply each inference
        updates = {}
        for inf in inferences:
            field_path = inf["field"]
            value = inf["value"]

            # Parse field path (e.g., "persona.role" -> {"persona": {"role": value}})
            parts = field_path.split(".")
            if len(parts) == 2:
                category, key = parts
                if category not in updates:
                    updates[category] = {}
                updates[category][key] = value

            # Add to evidence log
            self.db.add_evidence_to_mental_model(
                client_id=client_id,
                user_email=user_email,
                signal=inf["signal"],
                inference=f"{field_path}={value}",
                field=field_path,
                confidence=inf["confidence"],
                source=inf["source"],
                platform=platform,
            )

        # Update the model
        if updates:
            return self.db.update_mental_model(client_id, user_email, updates, platform)

        return None

    def get_context_for_diana(
        self, client_id: str, user_email: str, platform: str = "custom_platform"
    ) -> str:
        """Generate context string for Diana's system prompt based on mental model"""
        if not self.db:
            return ""

        policy = self.db.get_behavior_policy_for_client(client_id, user_email, platform)
        model = self.db.get_mental_model(client_id, user_email, platform)

        if not model:
            return ""

        context_parts = []

        # Communication adaptation
        lang_level = policy.get("language_level", "mixed")
        if lang_level == "non-technical":
            context_parts.append(
                "- Use simple, business-focused language. Avoid technical jargon."
            )
        elif lang_level == "technical":
            context_parts.append(
                "- User is technical. Feel free to use precise technical terms."
            )

        # Tone adaptation
        tone = policy.get("tone", "confident")
        if tone == "reassuring":
            context_parts.append(
                "- User seems anxious. Be extra reassuring and emphasize reliability."
            )
        elif tone == "data_driven":
            context_parts.append(
                "- User is skeptical. Provide data, benchmarks, and concrete evidence."
            )

        # Strategy adaptation
        strategy = policy.get("default_strategy", "min_ops")
        if strategy == "min_cost":
            context_parts.append(
                "- User is cost-sensitive. Lead with cost-effective options."
            )
        elif strategy == "fastest_delivery":
            context_parts.append(
                "- User has time pressure. Prioritize speed to deploy."
            )
        elif strategy == "max_reliability":
            context_parts.append(
                "- User is risk-averse. Emphasize reliability and proven solutions."
            )

        # Service preferences
        avoid = policy.get("avoid_services", [])
        prefer = policy.get("prefer_services", [])

        if avoid:
            context_parts.append(
                f"- Avoid recommending: {', '.join(avoid)} (low maturity)"
            )
        if prefer:
            context_parts.append(
                f"- Prefer: {', '.join(prefer)} (managed, lower ops burden)"
            )

        # Constraints
        if policy.get("time_pressure") == "high":
            context_parts.append(
                "- URGENT: Client has tight deadline. Keep solutions simple."
            )
        if policy.get("budget_sensitivity") == "high":
            context_parts.append(
                "- Budget constrained. Always mention cost implications."
            )

        if not context_parts:
            return ""

        return "\n\n**Client Context (from Mental Model):**\n" + "\n".join(
            context_parts
        )


# Global extractor instance (will be initialized with db)
extractor = None


def init_extractor(db_instance):
    """Initialize the global extractor with database instance"""
    global extractor
    extractor = MentalModelExtractor(db_instance)
    return extractor


def get_extractor() -> Optional[MentalModelExtractor]:
    """Get the global extractor instance"""
    return extractor
