"""
Confidence and Provenance Tagging Engine for SeroDeep AI (Layer 8)
Applies strict evidence badges (Detected, Reconstructed, Inferred) and
overall reconstruction confidence scores to all extracted facts.
"""

from typing import Dict, Any, List
from app.schemas.pipeline_schema import ProvenanceEnum, InferredClaim


class ProvenanceTagger:
    """
    Layer 8: Confidence & Provenance Tagging Engine
    """

    @classmethod
    def compute_overall_confidence(
        cls,
        detected_steps: List[Any],
        inferred_claims: List[InferredClaim],
        model_family: str,
    ) -> float:
        """
        Calculates an aggregate confidence score for the entire pipeline reconstruction.
        Detected facts carry weight 1.0; Inferred facts carry their calibrated probability.
        """
        scores = [1.0, 1.0]  # Model type and parameter extraction are 100% deterministic

        if len(detected_steps) > 0:
            # Preprocessing was explicitly detected
            scores.append(1.0)
        else:
            # Preprocessing was inferred
            prep_claim = next((c for c in inferred_claims if c.claim == "preprocessing_applied"), None)
            if prep_claim:
                scores.append(prep_claim.confidence)
            else:
                scores.append(0.70)

        # Dataset size / training facts
        for claim in inferred_claims:
            scores.append(claim.confidence)

        overall = sum(scores) / len(scores)
        return round(float(overall), 3)

    @classmethod
    def format_fact_tag(cls, provenance: ProvenanceEnum, confidence: float = 1.0) -> str:
        """Formats a human-readable tag string for reports and UI."""
        if provenance == ProvenanceEnum.DETECTED:
            return "[Detected (100%)]"
        elif provenance == ProvenanceEnum.RECONSTRUCTED:
            return "[Reconstructed (100%)]"
        elif provenance == ProvenanceEnum.INFERRED:
            return f"[Inferred ({confidence:.0%})]"
        return f"[{provenance}]"
