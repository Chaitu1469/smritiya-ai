from typing import Any
from sarvamai import AsyncSarvamAI, SarvamAI
from sarvamai.core.api_error import ApiError

from ..config import get_settings


class SarvamServiceError(RuntimeError):
    """Raised when a Sarvam API call fails with a user-actionable message."""


class SarvamConfigurationError(SarvamServiceError):
    """Raised when SARVAM_API_KEY is missing or invalid."""


def get_sarvam_client() -> SarvamAI:
    settings = get_settings()
    if not settings.has_api_key:
        raise SarvamConfigurationError(
            "SARVAM_API_KEY is not configured in .env on the backend server. "
            "Add your Indus API key to .env and restart or reload the server to call Sarvam APIs."
        )
    return SarvamAI(api_subscription_key=settings.sarvam_api_key)


def get_async_sarvam_client() -> AsyncSarvamAI:
    settings = get_settings()
    if not settings.has_api_key:
        raise SarvamConfigurationError(
            "SARVAM_API_KEY is not configured in .env on the backend server. "
            "Add your Indus API key to .env and restart or reload the server to call live voice APIs."
        )
    return AsyncSarvamAI(api_subscription_key=settings.sarvam_api_key)


def format_sarvam_api_error(exc: Exception, service_name: str) -> SarvamServiceError:
    if isinstance(exc, SarvamConfigurationError):
        return SarvamServiceError(str(exc))
    if isinstance(exc, SarvamServiceError):
        return exc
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
