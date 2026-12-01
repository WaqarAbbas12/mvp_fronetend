"""
Preprocessing and Pipeline Step Detection Engine for SeroDeep AI (Layer 4)
Inspects scikit-learn Pipeline or ColumnTransformer steps if present.
Identifies whether preprocessing was explicitly serialized or must be inferred.
"""

from typing import Dict, Any, List, Optional
import numpy as np


class PipelineStepDetector:
    """
    Layer 4: Preprocessing / Pipeline Step Detection
    """

    @classmethod
    def detect_preprocessing_steps(
        cls,
        original_object: Any,
        pipeline_steps: Optional[List[Any]] = None
    ) -> Dict[str, Any]:
        """
        Detects transformer steps if serialized as part of a Pipeline.
        """
        detected_transformers = []
        is_pipeline = False

        steps_to_check = pipeline_steps
        if steps_to_check is None and hasattr(original_object, "steps"):
            steps_to_check = list(original_object.steps)

        if steps_to_check and len(steps_to_check) > 1:
            is_pipeline = True
            # All steps except the last one (which is the estimator) are preprocessing steps
            transformer_steps = steps_to_check[:-1]
            for step_name, transformer in transformer_steps:
                t_info = cls._inspect_transformer(step_name, transformer)
                detected_transformers.append(t_info)

        return {
            "has_pipeline": is_pipeline,
            "detected_steps": detected_transformers,
            "step_names": [t["name"] for t in detected_transformers],
            "gap_flag": len(detected_transformers) == 0,
            "gap_explanation": (
                "No serialized preprocessing pipeline detected in artifact. "
                "The model was saved as a bare estimator. Preprocessing must be inferred from parameter signatures."
                if len(detected_transformers) == 0 else None
            ),
        }

    @classmethod
    def _inspect_transformer(cls, step_name: str, transformer: Any) -> Dict[str, Any]:
        """Extracts parameters and fitted statistics from a single transformer."""
        cls_name = transformer.__class__.__name__
        params = {}
        fitted = {}

        if hasattr(transformer, "get_params"):
            try:
                for k, v in transformer.get_params().items():
                    if isinstance(v, (int, float, bool, str, type(None))):
                        params[k] = v
            except Exception:
                pass

        # Check common fitted attributes for standard scalers/encoders
        for attr in ["mean_", "scale_", "var_", "data_min_", "data_max_", "center_", "categories_", "n_features_in_"]:
            if hasattr(transformer, attr):
                val = getattr(transformer, attr)
                if isinstance(val, np.ndarray):
                    fitted[attr] = {
                        "shape": list(val.shape),
                        "sample": [round(float(x), 4) for x in val.ravel()[:5]],
                    }
                elif isinstance(val, (int, float, bool, str)):
                    fitted[attr] = val

        return {
            "name": step_name,
            "transformer_class": cls_name,
            "params": params,
            "fitted_attributes": fitted,
        }
