"""
Application Configuration for SeroDeep AI
"""

from typing import List, Optional
from pydantic import BaseModel
import os
from pathlib import Path
from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[3]
load_dotenv(PROJECT_ROOT / ".env.development.local", override=False)
load_dotenv(override=False)


def allowed_origins() -> List[str]:
    configured = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000")
    return [origin.strip() for origin in configured.split(",") if origin.strip()]


class Settings(BaseModel):
    PROJECT_NAME: str = "SeroDeep AI"
    API_V1_STR: str = "/api/v1"
    VERSION: str = "1.0.0"
    DESCRIPTION: str = (
        "GenAI-Based Reconstruction and Backtracking of Machine Learning Training Pipelines. "
        "Introspects scikit-learn models (Linear Regression, Logistic Regression, Decision Tree, Random Forest) "
        "and reconstructs the training pipeline."
    )

    # Security & limits
    MAX_UPLOAD_SIZE_BYTES: int = 50 * 1024 * 1024  # 50 MB
    ALLOWED_EXTENSIONS: List[str] = [".pkl", ".joblib", ".pickle"]

    # Model storage / artifact paths
    BASE_DIR: Path = Path(__file__).resolve().parent.parent.parent
    META_MODEL_PATH: Path = BASE_DIR / "app" / "models" / "meta_model.pkl"
    REPORT_OUTPUT_DIR: Path = BASE_DIR / "reports"

    # GenAI / LLM Settings
    GROQ_API_KEY: Optional[str] = os.getenv("GROQ_API_KEY", None)
    GROQ_MODEL: str = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")

    # Auth configuration
    AUTH_BOOTSTRAP_ADMIN_EMAIL: Optional[str] = os.getenv("AUTH_BOOTSTRAP_ADMIN_EMAIL")
    GOOGLE_CLIENT_ID: Optional[str] = os.getenv("GOOGLE_CLIENT_ID")
    GOOGLE_CLIENT_SECRET: Optional[str] = os.getenv("GOOGLE_CLIENT_SECRET")
    GOOGLE_REDIRECT_URI: Optional[str] = os.getenv("GOOGLE_REDIRECT_URI")
    AUTH_COOKIE_SECURE: bool = os.getenv("AUTH_COOKIE_SECURE", "true").strip().lower() in {"1", "true", "yes"}
    AUTH_COOKIE_SAMESITE: str = os.getenv("AUTH_COOKIE_SAMESITE", "none").strip().lower()

    # CORS uses explicit origins because auth cookies are enabled.
    CORS_ORIGINS: List[str] = allowed_origins()


settings = Settings()

# Ensure reports directory exists
settings.REPORT_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
