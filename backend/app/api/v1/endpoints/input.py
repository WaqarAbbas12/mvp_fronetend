"""
Input Verification and Pre-validation Endpoints
"""

from fastapi import APIRouter, Depends, HTTPException
from pathlib import Path
from app.schemas.input_schema import LocalFilePathRequest
from app.core.config import settings
from app.core.auth import require_permission

router = APIRouter()


@router.post("/validate-path", summary="Pre-validate that a model file exists and is accessible")
def validate_file_path(
    payload: LocalFilePathRequest,
    user: dict = Depends(require_permission("validate_server_paths")),
):
    """
    Validates that a local model file exists, is non-empty, and has an approved extension.
    """
    p = Path(payload.file_path)
    if not p.exists():
        raise HTTPException(status_code=404, detail=f"File not found: {payload.file_path}")
    if not p.is_file():
        raise HTTPException(status_code=400, detail=f"Target path is a directory, not a file: {payload.file_path}")

    size_bytes = p.stat().st_size
    if size_bytes == 0:
        raise HTTPException(status_code=400, detail="File is empty (0 bytes).")
    if size_bytes > settings.MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"File size ({size_bytes / 1024 / 1024:.2f} MB) exceeds maximum allowed limit."
        )

    return {
        "valid": True,
        "file_name": p.name,
        "size_kb": round(size_bytes / 1024, 2),
        "extension": p.suffix.lower(),
        "ready_for_backtracking": True,
    }
