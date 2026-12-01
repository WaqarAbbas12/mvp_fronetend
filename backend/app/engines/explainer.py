"""
GenAI Explanation Engine for SeroDeep AI (Layer 7)
Transforms the structured payload of Detected and Inferred facts into a rigorous,
human-readable pipeline narrative.
Integrates with Groq LLM API and provides a robust fallback deterministic engine.
"""

import json
from typing import Dict, Any, List, Optional
from app.core.config import settings
from app.schemas.pipeline_schema import GenAINarrative, InferredClaim


PROMPT_TEMPLATE = """You are SeroDeep AI, an expert machine learning reverse-engineering and explainability system.
Analyze the following structured payload extracted from a serialized scikit-learn model artifact.

RULES:
1. Strictly separate facts into [Detected], [Reconstructed], and [Inferred].
2. For any Inferred claim, always state the confidence percentage verbatim (e.g., "[Inferred (85% confidence)]"). Never state an inferred claim as certain truth.
3. STRICT FACTUAL CONSISTENCY: NEVER invent numbers, hyperparameters, feature counts, or metrics not present in the payload.
4. Output MUST be valid JSON adhering exactly to the following structure:
{
  "executive_summary": "High-level summary of the model and its likely origins...",
  "model_architecture": "Explanation of hyperparameters and what they imply about training choices...",
  "preprocessing_analysis": "Explanation of detected or inferred preprocessing transformations...",
  "training_data_signature": "Analysis of training data volume and class distribution signatures...",
  "recommendations_and_caveats": "Practical caveats for deployment, auditing, and retraining..."
}

STRUCTURED PAYLOAD:
"""


class GenAIExplanationEngine:
    """
    Layer 7: GenAI Explanation Engine
    """

    @classmethod
    def generate_explanation(
        cls,
        model_type: str,
        unwrapped_from: Optional[str],
        detected_hyperparams: Dict[str, Any],
        fitted_attributes: Dict[str, Any],
        detected_steps: List[Any],
        inferred_claims: List[InferredClaim],
        pipeline_order: List[str],
    ) -> GenAINarrative:
        """
        Generates structured GenAI narrative using Groq API if available,
        or deterministic template engine if offline/no key provided.
        """
        payload = {
            "model_type": model_type,
            "unwrapped_from": unwrapped_from,
            "detected": {
                "hyperparameters": detected_hyperparams,
                "fitted_attributes": fitted_attributes,
                "preprocessing_steps": detected_steps,
            },
            "reconstructed": {
                "pipeline_order": pipeline_order,
            },
            "inferred": [
                {
                    "claim": c.claim,
                    "value": c.value,
                    "confidence": c.confidence,
                    "evidence": c.evidence,
                }
                for c in inferred_claims
            ],
        }

        # Try Groq API if key is present
        if settings.GROQ_API_KEY:
            try:
                from groq import Groq
                client = Groq(api_key=settings.GROQ_API_KEY)
                completion = client.chat.completions.create(
                    model=settings.GROQ_MODEL,
                    messages=[
                        {
                            "role": "system",
                            "content": "You are a specialized ML diagnostic and reverse-engineering assistant. Return ONLY valid JSON.",
                        },
                        {"role": "user", "content": PROMPT_TEMPLATE + json.dumps(payload, indent=2)},
                    ],
                    temperature=0.2,
                    response_format={"type": "json_object"},
                )
                response_text = completion.choices[0].message.content
                parsed = json.loads(response_text)
                return GenAINarrative(
                    executive_summary=parsed.get("executive_summary", ""),
                    model_architecture=parsed.get("model_architecture", ""),
                    preprocessing_analysis=parsed.get("preprocessing_analysis", ""),
                    training_data_signature=parsed.get("training_data_signature", ""),
                    recommendations_and_caveats=parsed.get("recommendations_and_caveats", ""),
                    provenance_labeled_claims=cls._extract_provenance_claims(payload),
                )
            except Exception as e:
                print(f"GenAI API call failed or timed out: {e}. Falling back to deterministic engine.")

        # High-fidelity deterministic fallback engine
        return cls._generate_deterministic_narrative(payload, model_type, unwrapped_from, inferred_claims, pipeline_order)

    @classmethod
    def _generate_deterministic_narrative(
        cls,
        payload: Dict[str, Any],
        model_type: str,
        unwrapped_from: Optional[str],
        inferred_claims: List[InferredClaim],
        pipeline_order: List[str],
    ) -> GenAINarrative:
        """Deterministic, hallucination-free explanation generator."""
        n_features = payload["detected"]["fitted_attributes"].get("n_features_in_", "unknown")
        hyperparams = payload["detected"]["hyperparameters"]
        detected_steps = payload["detected"]["preprocessing_steps"]

        prep_claim = next((c for c in inferred_claims if c.claim == "preprocessing_applied"), None)
        size_claim = next((c for c in inferred_claims if c.claim == "training_rows_bucket"), None)

        # 1. Executive Summary
        unwrap_str = f" [Detected] unwrapped from an enclosing '{unwrapped_from}' container." if unwrapped_from else " [Detected] provided as a bare serialized estimator."
        summary = (
            f"The analyzed artifact is a {model_type}{unwrap_str} "
            f"The model was trained on an input feature space of {n_features} features [Detected]. "
            f"The reconstructed pipeline execution order is: {' -> '.join(pipeline_order)} [Reconstructed]."
        )

        # 2. Architecture & Hyperparameters
        arch_points = []
        if "Linear" in model_type:
            fit_i = hyperparams.get("fit_intercept", True)
            arch_points.append(f"Fitted intercept is set to {fit_i} [Detected], defining whether the regression line passes through the origin.")
        elif "Logistic" in model_type:
            c_val = hyperparams.get("C", 1.0)
            penalty = hyperparams.get("penalty", "l2")
            solver = hyperparams.get("solver", "lbfgs")
            arch_points.append(
                f"The logistic regression uses {penalty.upper()} regularization with inverse strength C={c_val} and '{solver}' solver [Detected]. "
                f"A C value of {c_val} indicates {'moderate' if 0.1 <= float(c_val) <= 10 else ('heavy' if float(c_val) < 0.1 else 'light')} regularization pressure during training."
            )
        elif "DecisionTree" in model_type:
            depth = hyperparams.get("max_depth")
            crit = hyperparams.get("criterion", "gini")
            depth_desc = f"max_depth is restricted to {depth}" if depth else "trees were allowed to grow until pure (max_depth=None)"
            arch_points.append(f"Tree splitting utilized the '{crit}' impurity criterion [Detected]. Growth constraints indicate {depth_desc} [Detected].")
        elif "RandomForest" in model_type:
            n_est = hyperparams.get("n_estimators", 100)
            bootstrap = hyperparams.get("bootstrap", True)
            arch_points.append(
                f"The ensemble consists of {n_est} decision trees with bootstrap sampling set to {bootstrap} [Detected]. "
                f"This ensemble size provides substantial variance reduction across individual tree estimators."
            )
        model_arch = " ".join(arch_points)

        # 3. Preprocessing Analysis
        if len(detected_steps) > 0:
            step_names = [s.get("transformer_class", "Transformer") for s in detected_steps]
            prep_analysis = (
                f"Explicit preprocessing was discovered in the pipeline: {', '.join(step_names)} [Detected]. "
                "These transformations were permanently serialized as upstream pipeline components."
            )
        elif prep_claim:
            prep_analysis = (
                f"No preprocessing pipeline was saved in the file [Detected]. "
                f"Statistical signature analysis indicates that '{prep_claim.value}' scaling was likely applied "
                f"[Inferred ({prep_claim.confidence:.0%} confidence)]. Evidence: {prep_claim.evidence}"
            )
        else:
            prep_analysis = "Preprocessing state could not be determined."

        # 4. Training Data Signature
        size_str = f"training cohort estimated in the '{size_claim.value}' range [Inferred ({size_claim.confidence:.0%} confidence)]" if size_claim else "training size undetermined"
        data_sig = (
            f"The model operated on {n_features} input columns [Detected]. "
            f"Internal split node distributions and parameter convergence suggest a {size_str}."
        )

        # 5. Recommendations & Caveats
        caveats = (
            "Auditing recommendation: When reproducing or retraining this pipeline, ensure input features match "
            f"the {n_features}-dimensional format and apply the identified preprocessing sequence. "
            "Note that inferred preprocessing represents high-probability statistical reverse-engineering, "
            "not a guarantee of original source code."
        )

        return GenAINarrative(
            executive_summary=summary,
            model_architecture=model_arch,
            preprocessing_analysis=prep_analysis,
            training_data_signature=data_sig,
            recommendations_and_caveats=caveats,
            provenance_labeled_claims=cls._extract_provenance_claims(payload),
        )

    @classmethod
    def _extract_provenance_claims(cls, payload: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Compiles an itemized list of all claims with their provenance badges."""
        claims = [
            {"claim": "Model Family", "value": payload["model_type"], "provenance": "Detected", "confidence": 1.0},
            {"claim": "Input Feature Count", "value": payload["detected"]["fitted_attributes"].get("n_features_in_"), "provenance": "Detected", "confidence": 1.0},
        ]
        if payload.get("unwrapped_from"):
            claims.append({"claim": "Container Wrapper", "value": payload["unwrapped_from"], "provenance": "Detected", "confidence": 1.0})

        for inf in payload.get("inferred", []):
            claims.append({
                "claim": inf["claim"],
                "value": inf["value"],
                "provenance": "Inferred",
                "confidence": inf["confidence"],
            })
        return claims
