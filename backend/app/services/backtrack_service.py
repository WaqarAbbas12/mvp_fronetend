"""
Backtrack Service for SeroDeep AI
Orchestrates Layers 1 through 9 into a complete end-to-end pipeline backtracking service.
"""

from pathlib import Path
from typing import Dict, Any, Optional, Union
import os

from app.core.security import safe_load_artifact, safe_unpickle, SecurityException
from app.engines.type_detector import ModelTypeDetector, UnsupportedModelException
from app.engines.extractor import AttributeExtractor
from app.engines.pipeline_detector import PipelineStepDetector
from app.engines.meta_model import MetaModelInferenceEngine
from app.engines.reconstructor import PipelineReconstructor
from app.engines.explainer import GenAIExplanationEngine
from app.engines.tagger import ProvenanceTagger
from app.engines.report_generator import ReportGenerator

from app.schemas.pipeline_schema import (
    ReconstructedPipeline,
    DetectedFacts,
    BacktrackResponse,
)


class BacktrackService:
    """
    Main Orchestration Service for SeroDeep AI
    """

    @classmethod
    def backtrack_model(
        cls,
        model_bytes_or_path: Union[bytes, str, Path],
        file_name: str = "uploaded_model.pkl",
        include_genai_narrative: bool = True,
        include_diagram: bool = True,
        generate_docx_report: bool = True,
        report_output_dir: Optional[Path] = None,
    ) -> BacktrackResponse:
        """
        Executes the full 9-layer backtracking pipeline.
        """
        file_metadata = {
            "file_name": file_name,
            "file_size_bytes": len(model_bytes_or_path) if isinstance(model_bytes_or_path, (bytes, bytearray)) else os.path.getsize(str(model_bytes_or_path)),
        }

        # -------------------------------------------------------------
        # Layer 1: Secure Ingestion & Restricted Deserialization
        # -------------------------------------------------------------
        try:
            raw_model = safe_load_artifact(model_bytes_or_path)
        except SecurityException as se:
            raise SecurityException(f"Layer 1 Security Rejection: {se}")
        except Exception as e:
            raise ValueError(f"Failed to securely deserialize model artifact: {e}")

        # -------------------------------------------------------------
        # Layer 2: Model Type Detection & Container Unwrapping
        # -------------------------------------------------------------
        unwrapped_model, wrapper_name, pipeline_steps = ModelTypeDetector.unwrap_container(raw_model)
        family_key, canonical_name = ModelTypeDetector.detect_model_family(unwrapped_model)

        # -------------------------------------------------------------
        # Layer 3: Parameter & Attribute Extraction
        # -------------------------------------------------------------
        extraction_result = AttributeExtractor.extract(unwrapped_model, family_key)
        hyperparams = extraction_result["hyperparameters"]
        fitted_attrs = extraction_result["fitted_attributes"]
        derived_stats = extraction_result["derived_statistics"]

        # -------------------------------------------------------------
        # Layer 4: Preprocessing / Pipeline Step Detection
        # -------------------------------------------------------------
        step_detection = PipelineStepDetector.detect_preprocessing_steps(raw_model, pipeline_steps)
        detected_steps = step_detection["detected_steps"]
        step_names = step_detection["step_names"]

        # -------------------------------------------------------------
        # Layer 6: ML Meta-Model Inference Layer
        # (Executed before Layer 5 so inferred facts can populate the graph)
        # -------------------------------------------------------------
        inferred_claims = []
        if step_detection["gap_flag"]:
            # Model was bare; run statistical meta-model inference
            inferred_claims = MetaModelInferenceEngine.infer_pipeline_attributes(
                unwrapped_model, family_key, derived_stats
            )
        else:
            # Training rows bucket inference
            size_bucket, size_conf, size_ev = MetaModelInferenceEngine._infer_training_dataset_size(
                unwrapped_model, family_key, derived_stats
            )
            from app.schemas.pipeline_schema import InferredClaim
            inferred_claims.append(
                InferredClaim(claim="training_rows_bucket", value=size_bucket, confidence=size_conf, evidence=size_ev)
            )

        # -------------------------------------------------------------
        # Layer 5: Rule-Based Pipeline Reconstruction Engine
        # -------------------------------------------------------------
        reconstruction = PipelineReconstructor.reconstruct_pipeline(
            model_family=family_key,
            canonical_name=canonical_name,
            unwrapped_from=wrapper_name,
            detected_steps=detected_steps,
            hyperparameters=hyperparams,
            fitted_attributes=fitted_attrs,
            inferred_claims=inferred_claims,
        )
        reconstructed_facts = reconstruction["reconstructed_facts"]
        pipeline_graph = reconstruction["graph"] if include_diagram else None

        # -------------------------------------------------------------
        # Layer 8: Confidence & Provenance Tagging
        # -------------------------------------------------------------
        overall_confidence = ProvenanceTagger.compute_overall_confidence(
            detected_steps, inferred_claims, family_key
        )

        # -------------------------------------------------------------
        # Layer 7: GenAI Explanation Engine
        # -------------------------------------------------------------
        genai_narrative = None
        if include_genai_narrative:
            genai_narrative = GenAIExplanationEngine.generate_explanation(
                model_type=canonical_name,
                unwrapped_from=wrapper_name,
                detected_hyperparams=hyperparams,
                fitted_attributes=fitted_attrs,
                detected_steps=detected_steps,
                inferred_claims=inferred_claims,
                pipeline_order=reconstructed_facts.pipeline_order,
            )

        # Assemble canonical ReconstructedPipeline schema
        pipeline_result = ReconstructedPipeline(
            model_type=canonical_name,
            unwrapped_from=wrapper_name,
            detected=DetectedFacts(
                hyperparameters=hyperparams,
                fitted_attributes=fitted_attrs,
                preprocessing_steps=step_names,
            ),
            reconstructed=reconstructed_facts,
            inferred=inferred_claims,
            graph=pipeline_graph,
            genai_narrative=genai_narrative,
            confidence_score=overall_confidence,
            file_metadata=file_metadata,
        )

        # -------------------------------------------------------------
        # Layer 9: Report & Document Generation
        # -------------------------------------------------------------
        docx_download_url = None
        if generate_docx_report:
            report_file_path = ReportGenerator.generate_docx_report(
                pipeline_result,
                file_name=file_name,
                output_dir=report_output_dir,
            )
            docx_download_url = f"/api/v1/backtrack/report/{report_file_path.name}"

        return BacktrackResponse(
            status="success",
            message=f"Successfully backtracked pipeline for {canonical_name}",
            data=pipeline_result,
            docx_download_url=docx_download_url,
        )
