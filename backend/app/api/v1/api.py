"""
FastAPI V1 Router Aggregator for SeroDeep AI
"""

from fastapi import APIRouter
from app.api.v1.endpoints import auth, backtrack, health, input

api_router = APIRouter()

api_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])
api_router.include_router(health.router, prefix="/health", tags=["System & Health"])
api_router.include_router(backtrack.router, prefix="/backtrack", tags=["Pipeline Backtracking"])
api_router.include_router(input.router, prefix="/input", tags=["Input Pre-validation"])
