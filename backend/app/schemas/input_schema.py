"""
Input Schemas and Request Models for SeroDeep AI
"""

from typing import Optional, List
from pydantic import AliasChoices, BaseModel, Field, field_validator


class ModelAnalysisRequest(BaseModel):
    """
    Optional configuration parameters for model backtracking
    """
    include_genai_narrative: bool = Field(
        default=True,
        description="Whether to generate natural language narrative using GenAI"
    )
    include_diagram: bool = Field(
        default=True,
        description="Whether to construct the Mermaid diagram and graph representation"
    )
    generate_docx_report: bool = Field(
        default=True,
        description="Whether to render a downloadable Word (.docx) report"
    )


class LocalFilePathRequest(ModelAnalysisRequest):
    """
    Request model for inspecting a model file via its local filesystem path
    """
    file_path: str = Field(
        ...,
        validation_alias=AliasChoices("file_path", "path"),
        description="Absolute or relative path to the serialized model (.pkl / .joblib)"
    )

    @field_validator("file_path")
    @classmethod
    def validate_file_path(cls, v: str) -> str:
        clean_path = v.strip().strip("'\"")
        if not clean_path:
            raise ValueError("file_path cannot be empty")
        valid_exts = (".pkl", ".joblib", ".pickle")
        if not any(clean_path.lower().endswith(ext) for ext in valid_exts):
            raise ValueError(f"File must have one of the supported extensions: {', '.join(valid_exts)}")
        return clean_path
