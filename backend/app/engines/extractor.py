"""
Parameter and Fitted Attribute Extraction Engine for SeroDeep AI (Layer 3)
Extracts constructor hyperparameters, fitted attributes ending in '_',
and computes derived statistical vectors as documented in Section 6.
"""

from typing import Dict, Any, List
import numpy as np


def clean_val(val: Any) -> Any:
    """Recursively converts numpy numbers/arrays to standard JSON-serializable Python types."""
    if isinstance(val, (np.integer, int)):
        return int(val)
    if isinstance(val, (np.floating, float)):
        return round(float(val), 6)
    if isinstance(val, (np.bool_, bool)):
        return bool(val)
    if isinstance(val, np.ndarray):
        if val.size > 25:
            # Provide summary if array is huge
            return {
                "shape": list(val.shape),
                "sample": [clean_val(x) for x in val.ravel()[:15]],
                "min": clean_val(np.min(val)),
                "max": clean_val(np.max(val)),
                "mean": clean_val(np.mean(val)),
            }
        return [clean_val(x) for x in val.tolist()]
    if isinstance(val, dict):
        return {str(k): clean_val(v) for k, v in val.items()}
    if isinstance(val, (list, tuple)):
        return [clean_val(x) for x in val]
    return str(val) if val is not None else None


class AttributeExtractor:
    """
    Layer 3: Parameter & Attribute Extraction Engine
    """

    @classmethod
    def extract(cls, model: Any, family: str) -> Dict[str, Any]:
        """
        Extracts hyperparameters, fitted attributes, and derived statistics.
        """
        # 1. Hyperparameters via get_params()
        hyperparams = {}
        if hasattr(model, "get_params"):
            try:
                for k, v in model.get_params().items():
                    hyperparams[k] = clean_val(v)
            except Exception:
                pass

        # 2. Fitted attributes (attributes ending with '_')
        fitted_attrs = {}
        for attr in dir(model):
            if attr.endswith("_") and not attr.startswith("__") and attr not in ["_sklearn_version"]:
                try:
                    val = getattr(model, attr)
                    if callable(val):
                        continue
                    if attr == "tree_":
                        fitted_attrs["tree_summary"] = cls._extract_tree_summary(val)
                    elif attr == "estimators_":
                        fitted_attrs["estimators_count"] = len(val)
                    elif attr in ["coef_", "intercept_", "classes_", "feature_importances_", "n_features_in_", "n_iter_"]:
                        fitted_attrs[attr] = clean_val(val)
                except Exception:
                    continue

        # 3. Derived statistics
        derived_stats = cls._compute_derived_statistics(model, family)

        return {
            "hyperparameters": hyperparams,
            "fitted_attributes": fitted_attrs,
            "derived_statistics": derived_stats,
        }

    @classmethod
    def _extract_tree_summary(cls, tree: Any) -> Dict[str, Any]:
        """Summarizes tree_ structure without dumping the entire node array."""
        try:
            valid_mask = tree.feature != -2
            thresholds = tree.threshold[valid_mask]
            return {
                "node_count": int(tree.node_count),
                "max_depth": int(tree.max_depth),
                "root_samples": int(tree.n_node_samples[0]),
                "split_nodes_count": int(np.sum(valid_mask)),
                "leaf_nodes_count": int(np.sum(~valid_mask)),
                "threshold_range": [clean_val(np.min(thresholds)), clean_val(np.max(thresholds))] if len(thresholds) > 0 else [],
                "threshold_mean": clean_val(np.mean(thresholds)) if len(thresholds) > 0 else 0.0,
            }
        except Exception:
            return {"node_count": getattr(tree, "node_count", 0)}

    @classmethod
    def _compute_derived_statistics(cls, model: Any, family: str) -> Dict[str, Any]:
        """Computes statistical metrics useful for Layer 6 and GenAI explanation."""
        stats = {}

        # Linear & Logistic models
        if hasattr(model, "coef_") and model.coef_ is not None:
            coef = np.asarray(model.coef_).ravel()
            abs_coef = np.abs(coef)
            stats["coefficient_magnitude_mean"] = clean_val(np.mean(abs_coef))
            stats["coefficient_magnitude_std"] = clean_val(np.std(abs_coef))
            stats["coefficient_magnitude_max"] = clean_val(np.max(abs_coef))
            stats["coefficient_magnitude_min"] = clean_val(np.min(abs_coef))
            stats["sparsity_fraction"] = clean_val(np.mean(abs_coef < 1e-5))
            stats["coefficient_spread_ratio"] = clean_val(
                float(np.max(abs_coef) / (np.min(abs_coef) + 1e-9)) if len(abs_coef) > 0 else 1.0
            )

        # Trees & Forests
        if hasattr(model, "tree_"):
            t = model.tree_
            valid = t.feature != -2
            if np.any(valid):
                thresh = t.threshold[valid]
                stats["threshold_mean"] = clean_val(np.mean(thresh))
                stats["threshold_std"] = clean_val(np.std(thresh))
                stats["threshold_min"] = clean_val(np.min(thresh))
                stats["threshold_max"] = clean_val(np.max(thresh))
                stats["fraction_thresholds_in_0_1"] = clean_val(np.mean((thresh >= 0.0) & (thresh <= 1.0)))
            stats["realized_depth"] = int(t.max_depth)
            stats["total_nodes"] = int(t.node_count)
            stats["estimated_training_samples"] = int(t.n_node_samples[0])

        if hasattr(model, "estimators_") and len(model.estimators_) > 0:
            depths = [e.tree_.max_depth for e in model.estimators_]
            stats["ensemble_size"] = len(model.estimators_)
            stats["mean_tree_depth"] = clean_val(np.mean(depths))
            stats["max_tree_depth"] = int(np.max(depths))
            stats["estimated_bootstrap_samples"] = int(model.estimators_[0].tree_.n_node_samples[0])

        if hasattr(model, "feature_importances_") and model.feature_importances_ is not None:
            fi = np.asarray(model.feature_importances_).ravel()
            stats["feature_importance_gini"] = clean_val(np.sum(fi ** 2))
            stats["dominant_feature_share"] = clean_val(np.max(fi))
            stats["active_features_count"] = int(np.sum(fi > 1e-4))

        return stats
