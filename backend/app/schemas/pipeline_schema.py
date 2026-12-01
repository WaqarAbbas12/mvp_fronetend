"""
Pydantic Schemas for SeroDeep AI
Implements Appendix A: Reconstructed Pipeline JSON Schema and related data transfer models.
"""

from enum import Enum
from typing import Any, Dict, List, Optional, Union
from pydantic import AliasChoices, BaseModel, Field, field_validator


class ProvenanceEnum(str, Enum):
    DETECTED = "Detected"
    RECONSTRUCTED = "Reconstructed"
    INFERRED = "Inferred"


class InferredClaim(BaseModel):
    claim: str = Field(..., description="Name of the inferred characteristic (e.g., preprocessing_type, was_scaled)")
    value: Any = Field(..., description="Inferred value")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Confidence score between 0.0 and 1.0")
    evidence: Optional[str] = Field(None, description="Statistical signature or reasoning for the claim")


class DetectedFacts(BaseModel):
    hyperparameters: Dict[str, Any] = Field(default_factory=dict, description="Model constructor hyperparameters")
    fitted_attributes: Dict[str, Any] = Field(default_factory=dict, description="Learned parameters (weights, splits, etc.)")
    preprocessing_steps: List[str] = Field(default_factory=list, description="Explicitly detected transformers in pipeline")


class ReconstructedFacts(BaseModel):
    pipeline_order: List[str] = Field(default_factory=list, description="Ordered sequence of pipeline operations")
    data_flow_description: str = Field("", description="Summary description of the flow of data")


class PipelineNode(BaseModel):
    id: str
    label: str
    category: str = Field(..., description="Input, Preprocessing, Estimator, Output")
    provenance: ProvenanceEnum
    confidence: float = Field(1.0, ge=0.0, le=1.0)
    details: Dict[str, Any] = Field(default_factory=dict)


class PipelineEdge(BaseModel):
    from_node: str
    to_node: str
    label: Optional[str] = None


class PipelineGraph(BaseModel):
    nodes: List[PipelineNode] = Field(default_factory=list)
    edges: List[PipelineEdge] = Field(default_factory=list)
    mermaid: str = Field("", description="Mermaid diagram representation of the pipeline graph")


class GenAINarrative(BaseModel):
    executive_summary: str
    model_architecture: str
    preprocessing_analysis: str
    training_data_signature: str
    recommendations_and_caveats: str
    provenance_labeled_claims: List[Dict[str, Any]] = Field(default_factory=list)


class ReconstructedPipeline(BaseModel):
    """
    Appendix A schema representation of the reconstructed pipeline
    """
    model_type: str = Field(..., description="Concrete model class or family")
    unwrapped_from: Optional[str] = Field(None, description="Parent container if unwrapped (e.g., Pipeline, GridSearchCV)")
    detected: DetectedFacts
    reconstructed: ReconstructedFacts
    inferred: List[InferredClaim]
    graph: Optional[PipelineGraph] = None
    genai_narrative: Optional[GenAINarrative] = None
    confidence_score: float = Field(..., ge=0.0, le=1.0, description="Overall pipeline reconstruction confidence")
    file_metadata: Dict[str, Any] = Field(default_factory=dict)


class BacktrackResponse(BaseModel):
    status: str = "success"
    message: str = "Pipeline successfully reconstructed"
    data: ReconstructedPipeline
    docx_download_url: Optional[str] = None


class FilePathInput(BaseModel):
    file_path: str = Field(
        ...,
        validation_alias=AliasChoices("file_path", "path"),
        description="Local path to .pkl or .joblib file to backtrack. Use forward slashes (/) or double backslashes (\\\\) on Windows.",
        json_schema_extra={"examples": ["serodeep_dataset/models/decision_tree_minmax_0000.pkl"]}
    )

    @field_validator("file_path", mode="before")
    @classmethod
    def normalize_path(cls, v: Any) -> str:
        if isinstance(v, str):
            # Replace single backslashes with forward slashes for Windows paths
            v = v.replace("\\", "/").strip().strip("'\"")
        return v

    @field_validator("file_path")
    @classmethod
    def validate_model_extension(cls, value: str) -> str:
        if not value.lower().endswith((".pkl", ".pickle", ".joblib")):
            raise ValueError("File must have a .pkl, .pickle, or .joblib extension.")
        return value
