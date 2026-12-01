"""Lazy PostgreSQL pool for the FastAPI service."""

import asyncio
import os
from typing import Optional

import asyncpg
from asyncpg.pool import Pool
from fastapi import HTTPException

_pool: Optional[Pool] = None
_pool_lock = asyncio.Lock()


async def get_pool() -> Pool:
    global _pool
    if _pool is not None:
        return _pool

    async with _pool_lock:
        if _pool is not None:
            return _pool

        database_url = os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL")
        if not database_url:
            raise HTTPException(status_code=503, detail="PostgreSQL is not configured for the authentication service.")

        try:
            _pool = await asyncpg.create_pool(
                dsn=database_url,
                min_size=1,
                max_size=5,
                command_timeout=15,
            )
        except (asyncpg.PostgresError, OSError, ValueError) as error:
            raise HTTPException(status_code=503, detail="The PostgreSQL authentication database is unavailable.") from error

    return _pool


async def close_pool() -> None:
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None
