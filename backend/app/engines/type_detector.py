"""
Model Type Detector and Unwrapping Engine for SeroDeep AI (Layer 2)
Identifies the concrete model family (Linear Regression, Logistic Regression,
Decision Tree, Random Forest) and unwraps meta-estimators/Pipelines.
"""

from typing import Tuple, Optional, Any
import numpy as np


class UnsupportedModelException(Exception):
    """Raised when an uploaded model does not belong to the four supported families."""
    pass


class ModelTypeDetector:
    """
    Layer 2: Model Type Detection & Container Unwrapping
    """

    SUPPORTED_FAMILIES = {
        "linear_regression": "Linear Regression",
        "logistic_regression": "Logistic Regression",
        "decision_tree": "Decision Tree",
        "random_forest": "Random Forest",
    }

    @classmethod
    def unwrap_container(cls, obj: Any) -> Tuple[Any, Optional[str], Optional[list]]:
        """
        Unwraps Pipeline, GridSearchCV, RandomizedSearchCV, or CalibratedClassifierCV.
        Returns:
            (unwrapped_estimator, wrapper_type_string, detected_pipeline_steps)
        """
        unwrapped = obj
        wrapper_name = None
        pipeline_steps = None

        cls_name = obj.__class__.__name__
        mod_name = getattr(obj.__class__, "__module__", "")

        # 1. Pipeline check
        if hasattr(obj, "steps") and hasattr(obj, "named_steps"):
            wrapper_name = f"{mod_name}.{cls_name}"
            pipeline_steps = list(obj.steps)
            # The final step is the estimator
            unwrapped = obj.steps[-1][1]

        # 2. Search / Tuning CV wrapper check
        elif hasattr(obj, "best_estimator_"):
            wrapper_name = f"{mod_name}.{cls_name}"
            unwrapped = obj.best_estimator_
            if hasattr(unwrapped, "steps"):
                pipeline_steps = list(unwrapped.steps)
                unwrapped = unwrapped.steps[-1][1]

        # 3. CalibratedClassifierCV check
        elif hasattr(obj, "calibrated_classifiers_") and len(obj.calibrated_classifiers_) > 0:
            wrapper_name = f"{mod_name}.{cls_name}"
            unwrapped = getattr(obj.calibrated_classifiers_[0], "estimator", obj)

        return unwrapped, wrapper_name, pipeline_steps

    @classmethod
    def detect_model_family(cls, estimator: Any) -> Tuple[str, str]:
        """
        Determines the concrete model family and canonical class name.
        Uses primary class inspection and Table 1 fallback signatures.
        Returns:
            (family_key, canonical_name)
        """
        class_name = estimator.__class__.__name__

        # Primary checks
        if "LinearRegression" in class_name or "Ridge" in class_name or "Lasso" in class_name:
            return "linear_regression", class_name
        if "LogisticRegression" in class_name:
            return "logistic_regression", class_name
        if "DecisionTree" in class_name:
            return "decision_tree", class_name
        if "RandomForest" in class_name:
            return "random_forest", class_name

        # Fallback signature checks (Roadmap Table 1)
        # Random Forest: has estimators_ list of DecisionTree-like objects
        if hasattr(estimator, "estimators_") and isinstance(getattr(estimator, "estimators_"), (list, np.ndarray)):
            if len(estimator.estimators_) > 0 and hasattr(estimator.estimators_[0], "tree_"):
                return "random_forest", class_name

        # Decision Tree: has tree_ attribute
        if hasattr(estimator, "tree_") and hasattr(estimator.tree_, "node_count"):
            return "decision_tree", class_name

        # Logistic Regression: has coef_, intercept_, classes_, and predict_proba or decision_function
        if hasattr(estimator, "coef_") and hasattr(estimator, "classes_") and (
            hasattr(estimator, "decision_function") or hasattr(estimator, "predict_proba")
        ):
            return "logistic_regression", class_name

        # Linear Regression: has coef_, intercept_, and NO classes_
        if hasattr(estimator, "coef_") and hasattr(estimator, "intercept_") and not hasattr(estimator, "classes_"):
            return "linear_regression", class_name

        # Model outside scope
        raise UnsupportedModelException(
            f"Model '{class_name}' is not currently supported. "
            f"SeroDeep AI supports: Linear Regression, Logistic Regression, Decision Tree, and Random Forest."
        )
