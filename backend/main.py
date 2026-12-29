"""Vercel / ASGI entrypoint shim exposing `app` from the `app.main` package."""

from app.main import app

__all__ = ["app"]
