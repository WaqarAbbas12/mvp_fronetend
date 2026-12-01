"""
SeroDeep AI - Backend Application Entry Point
FastAPI Server for GenAI-Based Reconstruction and Backtracking of ML Training Pipelines.
"""

import sys
from pathlib import Path

# Ensure project root is in sys.path regardless of current working directory
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import asyncpg
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.api.v1.api import api_router
from app.core.security import SecurityException
from app.engines.type_detector import UnsupportedModelException

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description=settings.DESCRIPTION,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


# Exception Handlers
@app.exception_handler(SecurityException)
async def security_exception_handler(request: Request, exc: SecurityException):
    return JSONResponse(
        status_code=400,
        content={"status": "security_violation", "error": "Security Rejection", "detail": str(exc)},
    )


@app.exception_handler(UnsupportedModelException)
async def unsupported_model_exception_handler(request: Request, exc: UnsupportedModelException):
    return JSONResponse(
        status_code=422,
        content={"status": "unsupported_model", "error": "Model Outside Scope", "detail": str(exc)},
    )


@app.exception_handler(asyncpg.InvalidSchemaNameError)
@app.exception_handler(asyncpg.UndefinedTableError)
async def auth_schema_not_ready_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=503,
        content={"detail": "Authentication storage is not initialized. Apply backend/auth-schema.sql to the configured PostgreSQL database."},
    )


# Include API v1 Router
app.include_router(api_router, prefix=settings.API_V1_STR)


@app.get("/", tags=["Root"])
def root():
    return {
        "app": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "purpose": "GenAI-Based Reconstruction and Backtracking of Machine Learning Training Pipelines",
        "documentation": "/docs",
        "health_check": f"{settings.API_V1_STR}/health",
        "supported_models": [
            "Linear Regression",
            "Logistic Regression",
            "Decision Tree",
            "Random Forest",
        ],
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
