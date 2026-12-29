from functools import lru_cache
from pathlib import Path
import os
import tempfile
from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(PROJECT_ROOT / "backend" / ".env", override=False)
load_dotenv(PROJECT_ROOT / ".env", override=False)


class Settings:
    """Application settings loaded from environment variables (server-side only)."""

    def __init__(self) -> None:
        self.project_root: Path = PROJECT_ROOT
        self.sarvam_api_key: str = os.getenv("SARVAM_API_KEY", "").strip()
        # Detect legacy/misnamed environment variables without ever exposing their values
        legacy_candidates = ("SARVAM_API_SUBSCRIPTION_KEY", "SARVAM_KEY", "SARVAM_TOKEN")
        self.misnamed_sarvam_env_vars: list[str] = [
            name for name in legacy_candidates if os.getenv(name, "").strip()
        ]
        self.admin_diagnostics_token: str = os.getenv("ADMIN_DIAGNOSTICS_TOKEN", "").strip()
        self.app_version: str = "1.0.0"
        vercel_env = os.getenv("VERCEL_ENV", "").strip().lower()
        if vercel_env == "production":
            self.deployment_env: str = "vercel-production"
        elif vercel_env:
            self.deployment_env = f"vercel-{vercel_env}"
        elif os.getenv("VERCEL"):
            self.deployment_env = "vercel"
        else:
            self.deployment_env = "local"
        self.sarvam_base_url: str = os.getenv("SARVAM_BASE_URL", "https://api.sarvam.ai").strip().rstrip("/")
        self.stt_model: str = os.getenv("STT_MODEL", "saaras:v4").strip()
        self.conversation_model: str = os.getenv("CONVERSATION_MODEL", "sarvam-105b-conversations").strip()
        self.story_model: str = os.getenv("STORY_MODEL", "sarvam-105b").strip()

        self.content_studio_enabled: bool = os.getenv("CONTENT_STUDIO_ENABLED", "true").lower() in ("1", "true", "yes")
        self.voice_cloning_enabled: bool = os.getenv("VOICE_CLONING_ENABLED", "true").lower() in ("1", "true", "yes")
        self.realtime_voice_enabled: bool = os.getenv("REALTIME_VOICE_ENABLED", "true").lower() in ("1", "true", "yes")
        self.dubbing_enabled: bool = os.getenv("DUBBING_ENABLED", "false").lower() in ("1", "true", "yes")

        is_vercel = bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))
        tmp_base = Path(tempfile.gettempdir()) / "smritiya"
        default_db = f"sqlite:///{tmp_base / 'smritiya.db'}" if is_vercel else "sqlite:///./data/smritiya.db"
        raw_db = os.getenv("DATABASE_URL", default_db).strip()
        if raw_db.startswith("sqlite:///"):
            rel_path = raw_db.replace("sqlite:///", "", 1)
            db_path = Path(rel_path)
            if not db_path.is_absolute():
                db_path = (tmp_base / db_path.name) if is_vercel else (PROJECT_ROOT / "backend" / db_path)
            self.db_path: Path = db_path
        else:
            self.db_path = (tmp_base / "smritiya.db") if is_vercel else (PROJECT_ROOT / "backend" / "data" / "smritiya.db")

        default_storage = str(tmp_base / "storage") if is_vercel else "./storage"
        raw_storage = os.getenv("STORAGE_DIR", default_storage).strip()
        storage_path = Path(raw_storage)
        if not storage_path.is_absolute():
            storage_path = (tmp_base / "storage") if is_vercel else (PROJECT_ROOT / "backend" / storage_path)
        self.is_ephemeral_serverless: bool = is_vercel
        self.storage_dir: Path = storage_path
        self.originals_dir: Path = storage_path / "originals"
        self.generated_dir: Path = storage_path / "generated"
        self.voice_samples_dir: Path = storage_path / "voice_samples"
        self.photos_dir: Path = storage_path / "photos"
        self.conversation_audio_dir: Path = storage_path / "conversations"
        self.legacy_dir: Path = storage_path / "legacy"
        self.documents_dir: Path = storage_path / "documents"

        self.max_upload_mb: int = int(os.getenv("MAX_UPLOAD_MB", "25"))
        self.max_upload_bytes: int = self.max_upload_mb * 1024 * 1024
        self.backend_host: str = os.getenv("BACKEND_HOST", "127.0.0.1")
        self.backend_port: int = int(os.getenv("BACKEND_PORT", "8000"))

        cors_raw = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
        self.cors_origins: list[str] = [o.strip() for o in cors_raw.split(",") if o.strip()]

    @property
    def has_api_key(self) -> bool:
        return bool(self.sarvam_api_key)

    def ensure_directories(self) -> None:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.originals_dir.mkdir(parents=True, exist_ok=True)
        self.generated_dir.mkdir(parents=True, exist_ok=True)
        self.voice_samples_dir.mkdir(parents=True, exist_ok=True)
        self.photos_dir.mkdir(parents=True, exist_ok=True)
        self.conversation_audio_dir.mkdir(parents=True, exist_ok=True)
        self.legacy_dir.mkdir(parents=True, exist_ok=True)
        self.documents_dir.mkdir(parents=True, exist_ok=True)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_directories()
    return settings
