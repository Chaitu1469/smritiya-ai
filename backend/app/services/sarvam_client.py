import asyncio
from functools import lru_cache
import weakref
from typing import Any

import httpx
from sarvamai import AsyncSarvamAI, SarvamAI
from sarvamai.core.api_error import ApiError
from sarvamai.environment import SarvamAIEnvironment

from ..config import get_settings

DEFAULT_HTTP_TIMEOUT = httpx.Timeout(60.0, connect=10.0)
DEFAULT_HTTP_LIMITS = httpx.Limits(max_connections=24, max_keepalive_connections=12)

_ASYNC_CLIENT_CACHE: weakref.WeakKeyDictionary[
    asyncio.AbstractEventLoop, tuple[str, str, httpx.AsyncClient, AsyncSarvamAI]
] = weakref.WeakKeyDictionary()


class SarvamServiceError(RuntimeError):
    """Raised when a Sarvam API call fails with a user-actionable message."""


class SarvamConfigurationError(SarvamServiceError):
    """Raised when SARVAM_API_KEY is missing or invalid."""


def _build_environment(base_url: str) -> SarvamAIEnvironment:
    cleaned = (base_url or "").strip().rstrip("/")
    default_env = SarvamAIEnvironment.PRODUCTION
    if not cleaned or cleaned == default_env.base:
        return default_env
    ws_base = cleaned.replace("https://", "wss://").replace("http://", "ws://")
    return SarvamAIEnvironment(
        base=cleaned,
        creative=f"{cleaned}/dubbing",
        production=ws_base,
    )


@lru_cache(maxsize=4)
def _cached_sync_client(api_key: str, base_url: str) -> SarvamAI:
    http_client = httpx.Client(timeout=DEFAULT_HTTP_TIMEOUT, limits=DEFAULT_HTTP_LIMITS)
    return SarvamAI(
        api_subscription_key=api_key,
        environment=_build_environment(base_url),
        httpx_client=http_client,
    )


def get_sarvam_client() -> SarvamAI:
    settings = get_settings()
    if not settings.has_api_key:
        raise SarvamConfigurationError(
            "SARVAM_API_KEY is not configured in .env on the backend server. "
            "Add your Indus API key to .env and restart or reload the server to call Sarvam APIs."
        )
    return _cached_sync_client(settings.sarvam_api_key, settings.sarvam_base_url)


def get_async_sarvam_client() -> AsyncSarvamAI:
    settings = get_settings()
    if not settings.has_api_key:
        raise SarvamConfigurationError(
            "SARVAM_API_KEY is not configured in .env on the backend server. "
            "Add your Indus API key to .env and restart or reload the server to call live voice APIs."
        )
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        http_client = httpx.AsyncClient(timeout=DEFAULT_HTTP_TIMEOUT, limits=DEFAULT_HTTP_LIMITS)
        return AsyncSarvamAI(
            api_subscription_key=settings.sarvam_api_key,
            environment=_build_environment(settings.sarvam_base_url),
            httpx_client=http_client,
        )

    cached = _ASYNC_CLIENT_CACHE.get(loop)
    if (
        cached is not None
        and cached[0] == settings.sarvam_api_key
        and cached[1] == settings.sarvam_base_url
        and not cached[2].is_closed
    ):
        return cached[3]

    http_client = httpx.AsyncClient(timeout=DEFAULT_HTTP_TIMEOUT, limits=DEFAULT_HTTP_LIMITS)
    client = AsyncSarvamAI(
        api_subscription_key=settings.sarvam_api_key,
        environment=_build_environment(settings.sarvam_base_url),
        httpx_client=http_client,
    )
    _ASYNC_CLIENT_CACHE[loop] = (
        settings.sarvam_api_key,
        settings.sarvam_base_url,
        http_client,
        client,
    )
    return client


def clear_client_caches() -> None:
    """Reset pooled HTTP/Sarvam clients when configuration changes or in tests."""
    _cached_sync_client.cache_clear()
    _ASYNC_CLIENT_CACHE.clear()


def format_sarvam_api_error(exc: Exception, service_name: str) -> SarvamServiceError:
    if isinstance(exc, SarvamConfigurationError):
        return SarvamServiceError(str(exc))
    if isinstance(exc, SarvamServiceError):
        return exc
    if isinstance(exc, (httpx.TimeoutException, asyncio.TimeoutError)):
        return SarvamServiceError(
            f"{service_name} timed out while waiting for Sarvam API. Please retry."
        )
    if isinstance(exc, ApiError):
        status = getattr(exc, "status_code", None)
        body: Any = getattr(exc, "body", None)
        if status in (401, 403):
            return SarvamServiceError(
                f"{service_name} authentication failed (HTTP {status}). Verify SARVAM_API_KEY in .env."
            )
        if status == 402:
            return SarvamServiceError(
                f"{service_name} failed due to insufficient Sarvam credits (HTTP 402)."
            )
        if status == 429:
            return SarvamServiceError(
                f"{service_name} rate limit reached (HTTP 429). Please wait a few seconds and retry."
            )
        return SarvamServiceError(
            f"{service_name} request failed (HTTP {status}): {body or str(exc)}"
        )
    return SarvamServiceError(f"{service_name} request failed: {exc}")
