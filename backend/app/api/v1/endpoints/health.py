"""
Health and System Status Endpoints
"""

from fastapi import APIRouter
from app.core.config import settings
from app.engines.meta_model import MetaModelInferenceEngine

router = APIRouter()


@router.get("", summary="Health Check")
def health_check():
    """
    Returns system status, version, and whether the Layer 6 ML meta-model is loaded.
    """
    meta_loaded = MetaModelInferenceEngine.load_meta_model() is not None
    return {
        "status": "healthy",
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "meta_model_ready": meta_loaded,
        "supported_models": [
            "LinearRegression",
            "LogisticRegression",
            "DecisionTreeClassifier / Regressor",
            "RandomForestClassifier / Regressor",
        ],
    }
