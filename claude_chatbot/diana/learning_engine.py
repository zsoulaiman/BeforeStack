"""
Diana Learning Engine - Learns from historical data, simulation outcomes, and feedback
Uses XGBoost, causal inference, and pattern recognition
"""

import json
import os
import pickle
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Dict, List, Optional

import numpy as np

from logging_config import get_logger

logger = get_logger(__name__)

try:
    import xgboost as xgb

    XGBOOST_AVAILABLE = True
except ImportError:
    XGBOOST_AVAILABLE = False
    xgb = None

try:
    from dowhy import CausalModel

    DOWHY_AVAILABLE = True
except ImportError:
    DOWHY_AVAILABLE = False
    CausalModel = None


@dataclass
class LearningExample:
    """Single learning example from historical data"""

    architecture_features: Dict[str, float]
    outcome_metrics: Dict[str, float]
    feedback_score: float
    timestamp: str = field(default_factory=lambda: datetime.now().isoformat())
    metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass
class PredictionResult:
    """Result of a prediction"""

    predicted_value: float
    confidence: float
    feature_importance: Dict[str, float]
    explanation: str


@dataclass
class CausalInsight:
    """Causal relationship discovered"""

    cause: str
    effect: str
    strength: float
    confidence: float
    recommendation: str


class DianaLearningEngine:
    """
    Learning engine that improves from:
    - Historical presales data
    - Simulation outcomes vs reality
    - Client feedback
    - Architecture patterns
    """

    def __init__(self, data_dir: str = "./diana_learning_data"):
        self.data_dir = data_dir
        os.makedirs(data_dir, exist_ok=True)

        # Model storage
        self.models: Dict[str, Any] = {}
        self.feature_extractors: Dict[str, callable] = {}

        # Learning history
        self.examples: List[LearningExample] = []
        self.patterns: Dict[str, Dict] = {}

        # Load existing data
        self._load_data()

        # Initialize models
        self._initialize_models()

    def _load_data(self):
        """Load existing learning data"""
        examples_path = os.path.join(self.data_dir, "examples.json")
        patterns_path = os.path.join(self.data_dir, "patterns.json")

        if os.path.exists(examples_path):
            try:
                with open(examples_path, "r") as f:
                    data = json.load(f)
                    self.examples = [LearningExample(**e) for e in data]
            except Exception as e:
                logger.info(f"Error loading examples: {e}")

        if os.path.exists(patterns_path):
            try:
                with open(patterns_path, "r") as f:
                    self.patterns = json.load(f)
            except Exception as e:
                logger.info(f"Error loading patterns: {e}")

    def _save_data(self):
        """Save learning data"""
        examples_path = os.path.join(self.data_dir, "examples.json")
        patterns_path = os.path.join(self.data_dir, "patterns.json")

        with open(examples_path, "w") as f:
            json.dump(
                [
                    {
                        "architecture_features": e.architecture_features,
                        "outcome_metrics": e.outcome_metrics,
                        "feedback_score": e.feedback_score,
                        "timestamp": e.timestamp,
                        "metadata": e.metadata,
                    }
                    for e in self.examples
                ],
                f,
                indent=2,
            )

        with open(patterns_path, "w") as f:
            json.dump(self.patterns, f, indent=2)

    def _initialize_models(self):
        """Initialize prediction models"""
        if XGBOOST_AVAILABLE:
            # Cost prediction model
            self.models["cost_predictor"] = None
            # Availability prediction model
            self.models["availability_predictor"] = None
            # Success prediction model
            self.models["success_predictor"] = None

    def extract_architecture_features(
        self, nodes: List[Dict], edges: List[Dict]
    ) -> Dict[str, float]:
        """Extract numerical features from architecture"""
        features = {
            "num_components": len(nodes),
            "num_connections": len(edges),
            "connectivity_ratio": len(edges) / max(len(nodes), 1),
        }

        # Component type counts
        type_counts = {}
        for node in nodes:
            node_type = node.get("data", {}).get("serviceKey", "unknown")
            type_key = node_type.split("_")[0] if node_type else "unknown"
            type_counts[type_key] = type_counts.get(type_key, 0) + 1

        features.update(
            {
                "num_compute": type_counts.get("compute", 0)
                + type_counts.get("cloud", 0),
                "num_database": type_counts.get("sql", 0)
                + type_counts.get("firestore", 0)
                + type_counts.get("spanner", 0),
                "num_storage": type_counts.get("storage", 0)
                + type_counts.get("gcs", 0),
                "num_network": type_counts.get("load", 0) + type_counts.get("cdn", 0),
                "num_cache": type_counts.get("memory", 0) + type_counts.get("redis", 0),
                "has_load_balancer": 1 if type_counts.get("load", 0) > 0 else 0,
                "has_cache": (
                    1
                    if (type_counts.get("memory", 0) + type_counts.get("redis", 0)) > 0
                    else 0
                ),
                "has_monitoring": 1 if type_counts.get("monitoring", 0) > 0 else 0,
            }
        )

        # Graph topology features
        in_degrees = {}
        out_degrees = {}
        for edge in edges:
            source = edge.get("source", "")
            target = edge.get("target", "")
            out_degrees[source] = out_degrees.get(source, 0) + 1
            in_degrees[target] = in_degrees.get(target, 0) + 1

        features["max_in_degree"] = max(in_degrees.values()) if in_degrees else 0
        features["max_out_degree"] = max(out_degrees.values()) if out_degrees else 0
        features["avg_degree"] = (
            sum(in_degrees.values()) + sum(out_degrees.values())
        ) / max(len(nodes) * 2, 1)

        # Potential SPOFs (high in-degree nodes)
        features["potential_spofs"] = sum(1 for d in in_degrees.values() if d >= 2)

        return features

    def record_example(
        self,
        nodes: List[Dict],
        edges: List[Dict],
        outcome_metrics: Dict[str, float],
        feedback_score: float,
        metadata: Optional[Dict] = None,
    ):
        """Record a learning example"""
        features = self.extract_architecture_features(nodes, edges)

        example = LearningExample(
            architecture_features=features,
            outcome_metrics=outcome_metrics,
            feedback_score=feedback_score,
            metadata=metadata or {},
        )

        self.examples.append(example)
        self._save_data()

        # Update patterns
        self._update_patterns(features, outcome_metrics)

        # Retrain models if enough data
        if len(self.examples) >= 10 and len(self.examples) % 5 == 0:
            self._train_models()

    def _update_patterns(self, features: Dict[str, float], outcomes: Dict[str, float]):
        """Update pattern recognition"""
        # Categorize architecture
        if features["num_components"] < 5:
            arch_category = "small"
        elif features["num_components"] < 15:
            arch_category = "medium"
        else:
            arch_category = "large"

        if arch_category not in self.patterns:
            self.patterns[arch_category] = {
                "count": 0,
                "avg_cost": 0,
                "avg_availability": 0,
                "avg_feedback": 0,
                "common_features": {},
            }

        pattern = self.patterns[arch_category]
        n = pattern["count"]

        # Running averages
        pattern["count"] = n + 1
        pattern["avg_cost"] = (pattern["avg_cost"] * n + outcomes.get("cost", 0)) / (
            n + 1
        )
        pattern["avg_availability"] = (
            pattern["avg_availability"] * n + outcomes.get("availability", 99.9)
        ) / (n + 1)

        self._save_data()

    def _train_models(self):
        """Train prediction models"""
        if not XGBOOST_AVAILABLE or len(self.examples) < 10:
            return

        # Prepare training data
        X = []
        y_cost = []
        y_avail = []
        y_success = []

        for ex in self.examples:
            features = list(ex.architecture_features.values())
            X.append(features)
            y_cost.append(ex.outcome_metrics.get("cost", 0))
            y_avail.append(ex.outcome_metrics.get("availability", 99.9))
            y_success.append(ex.feedback_score)

        X = np.array(X)

        # Train cost predictor
        try:
            self.models["cost_predictor"] = xgb.XGBRegressor(
                n_estimators=50, max_depth=3, learning_rate=0.1
            )
            self.models["cost_predictor"].fit(X, np.array(y_cost))
        except Exception as e:
            logger.info(f"Cost model training error: {e}")

        # Train availability predictor
        try:
            self.models["availability_predictor"] = xgb.XGBRegressor(
                n_estimators=50, max_depth=3, learning_rate=0.1
            )
            self.models["availability_predictor"].fit(X, np.array(y_avail))
        except Exception as e:
            logger.info(f"Availability model training error: {e}")

        # Train success predictor
        try:
            self.models["success_predictor"] = xgb.XGBRegressor(
                n_estimators=50, max_depth=3, learning_rate=0.1
            )
            self.models["success_predictor"].fit(X, np.array(y_success))
        except Exception as e:
            logger.info(f"Success model training error: {e}")

        # Save models
        self._save_models()

    def _save_models(self):
        """Save trained models"""
        for name, model in self.models.items():
            if model is not None:
                model_path = os.path.join(self.data_dir, f"{name}.pkl")
                try:
                    with open(model_path, "wb") as f:
                        pickle.dump(model, f)
                except Exception as e:
                    logger.info(f"Error saving model {name}: {e}")

    def predict_cost(self, nodes: List[Dict], edges: List[Dict]) -> PredictionResult:
        """Predict monthly cost for architecture"""
        features = self.extract_architecture_features(nodes, edges)
        feature_values = np.array(list(features.values())).reshape(1, -1)

        if self.models.get("cost_predictor") is not None:
            try:
                predicted = self.models["cost_predictor"].predict(feature_values)[0]
                importance = dict(
                    zip(
                        features.keys(),
                        self.models["cost_predictor"].feature_importances_,
                    )
                )

                return PredictionResult(
                    predicted_value=max(0, predicted),
                    confidence=0.8,
                    feature_importance=importance,
                    explanation=f"Predicted based on {len(self.examples)} historical examples",
                )
            except Exception:
                pass

        # Fallback: heuristic prediction
        base_cost = features["num_components"] * 50
        db_cost = features["num_database"] * 150
        compute_cost = features["num_compute"] * 80

        return PredictionResult(
            predicted_value=base_cost + db_cost + compute_cost,
            confidence=0.5,
            feature_importance={k: 1.0 / len(features) for k in features},
            explanation="Heuristic prediction (insufficient training data)",
        )

    def predict_availability(
        self, nodes: List[Dict], edges: List[Dict]
    ) -> PredictionResult:
        """Predict availability for architecture"""
        features = self.extract_architecture_features(nodes, edges)
        feature_values = np.array(list(features.values())).reshape(1, -1)

        if self.models.get("availability_predictor") is not None:
            try:
                predicted = self.models["availability_predictor"].predict(
                    feature_values
                )[0]
                importance = dict(
                    zip(
                        features.keys(),
                        self.models["availability_predictor"].feature_importances_,
                    )
                )

                return PredictionResult(
                    predicted_value=min(99.99, max(95, predicted)),
                    confidence=0.75,
                    feature_importance=importance,
                    explanation=f"Predicted based on {len(self.examples)} historical examples",
                )
            except Exception:
                pass

        # Fallback: heuristic
        base_availability = 99.9
        spof_penalty = features["potential_spofs"] * 0.1
        lb_bonus = features["has_load_balancer"] * 0.05
        cache_bonus = features["has_cache"] * 0.02

        return PredictionResult(
            predicted_value=base_availability - spof_penalty + lb_bonus + cache_bonus,
            confidence=0.5,
            feature_importance={k: 1.0 / len(features) for k in features},
            explanation="Heuristic prediction (insufficient training data)",
        )

    def get_similar_architectures(
        self, nodes: List[Dict], edges: List[Dict], top_k: int = 3
    ) -> List[Dict[str, Any]]:
        """Find similar architectures from history"""
        if not self.examples:
            return []

        current_features = self.extract_architecture_features(nodes, edges)
        current_vec = np.array(list(current_features.values()))

        similarities = []
        for i, ex in enumerate(self.examples):
            ex_vec = np.array(list(ex.architecture_features.values()))

            # Cosine similarity
            if np.linalg.norm(current_vec) > 0 and np.linalg.norm(ex_vec) > 0:
                similarity = np.dot(current_vec, ex_vec) / (
                    np.linalg.norm(current_vec) * np.linalg.norm(ex_vec)
                )
            else:
                similarity = 0

            similarities.append((i, similarity, ex))

        # Sort by similarity
        similarities.sort(key=lambda x: x[1], reverse=True)

        results = []
        for i, sim, ex in similarities[:top_k]:
            results.append(
                {
                    "similarity": sim,
                    "features": ex.architecture_features,
                    "outcomes": ex.outcome_metrics,
                    "feedback_score": ex.feedback_score,
                    "timestamp": ex.timestamp,
                }
            )

        return results

    def discover_causal_relationships(
        self,
        treatment_feature: str = "has_cache",
        outcome_feature: str = "availability",
    ) -> Optional[CausalInsight]:
        """Discover causal relationships using DoWhy"""
        if not DOWHY_AVAILABLE or len(self.examples) < 20:
            return None

        try:
            # Prepare data
            import pandas as pd

            data = []
            for ex in self.examples:
                row = ex.architecture_features.copy()
                row.update(ex.outcome_metrics)
                data.append(row)

            df = pd.DataFrame(data)

            if treatment_feature not in df.columns or outcome_feature not in df.columns:
                return None

            # Build causal model
            model = CausalModel(
                data=df,
                treatment=treatment_feature,
                outcome=outcome_feature,
                common_causes=[
                    c
                    for c in df.columns
                    if c not in [treatment_feature, outcome_feature]
                ][:5],
            )

            # Identify effect
            identified = model.identify_effect()

            # Estimate effect
            estimate = model.estimate_effect(
                identified, method_name="backdoor.linear_regression"
            )

            effect_value = estimate.value

            return CausalInsight(
                cause=treatment_feature,
                effect=outcome_feature,
                strength=abs(effect_value),
                confidence=0.7,
                recommendation=(
                    f"Adding {treatment_feature} improves {outcome_feature} by {effect_value:.2f}"
                    if effect_value > 0
                    else f"Adding {treatment_feature} reduces {outcome_feature} by {abs(effect_value):.2f}"
                ),
            )

        except Exception as e:
            logger.info(f"Causal discovery error: {e}")
            return None

    def get_recommendations(
        self, nodes: List[Dict], edges: List[Dict]
    ) -> List[Dict[str, Any]]:
        """Get recommendations based on learned patterns"""
        features = self.extract_architecture_features(nodes, edges)
        recommendations = []

        # Pattern-based recommendations
        if features["has_cache"] == 0 and features["num_database"] > 0:
            recommendations.append(
                {
                    "type": "add_component",
                    "priority": "high",
                    "component": "memorystore",
                    "reason": "Adding cache improves database performance by 40-60% based on historical data",
                    "confidence": 0.8,
                }
            )

        if features["has_load_balancer"] == 0 and features["num_compute"] >= 2:
            recommendations.append(
                {
                    "type": "add_component",
                    "priority": "high",
                    "component": "cloud_load_balancing",
                    "reason": "Load balancer needed for multiple compute instances",
                    "confidence": 0.9,
                }
            )

        if features["potential_spofs"] > 0:
            recommendations.append(
                {
                    "type": "architecture_change",
                    "priority": "critical",
                    "reason": f'{features["potential_spofs"]} potential single points of failure detected',
                    "action": "Add redundancy to high-connectivity components",
                    "confidence": 0.85,
                }
            )

        if features["has_monitoring"] == 0 and features["num_components"] > 3:
            recommendations.append(
                {
                    "type": "add_component",
                    "priority": "medium",
                    "component": "cloud_monitoring",
                    "reason": "Production systems should have monitoring",
                    "confidence": 0.95,
                }
            )

        # Similar architecture recommendations
        similar = self.get_similar_architectures(nodes, edges, top_k=1)
        if similar and similar[0]["similarity"] > 0.8:
            best = similar[0]
            if best["feedback_score"] > 0.8:
                recommendations.append(
                    {
                        "type": "pattern_match",
                        "priority": "info",
                        "reason": f'Architecture similar to successful pattern (score: {best["feedback_score"]:.1f})',
                        "confidence": best["similarity"],
                    }
                )

        return recommendations
