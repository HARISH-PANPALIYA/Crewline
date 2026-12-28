import hashlib
import re
import uuid
from abc import ABC, abstractmethod
from pathlib import Path

from apps.api.src.core.config import get_settings
from apps.api.src.core.errors import NotFoundError, ValidationAppError

ALLOWED_MIME_EXTENSIONS: dict[str, tuple[str, ...]] = {
    "application/pdf": (".pdf",),
    "image/jpeg": (".jpg", ".jpeg"),
    "image/png": (".png",),
    "image/webp": (".webp",),
}

_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


def sanitize_filename(name: str) -> str:
    base = Path(name).name
    cleaned = _SAFE_NAME_RE.sub("_", base).strip("._")
    return (cleaned or "document")[:120]


def detect_mime_from_magic(content: bytes) -> str | None:
    if content.startswith(b"%PDF-"):
        return "application/pdf"
    if content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(content) >= 12 and content[0:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "image/webp"
    return None


def validate_upload(filename: str, content: bytes, max_size_bytes: int) -> tuple[str, str, str]:
    """Validate uploaded bytes via magic headers and size. Returns (safe_name, mime, ext)."""
    if not content:
        raise ValidationAppError("Uploaded file is empty.")
    if len(content) > max_size_bytes:
        raise ValidationAppError(
            f"File exceeds maximum allowed size of {max_size_bytes // (1024 * 1024)} MB."
        )
    detected_mime = detect_mime_from_magic(content)
    if detected_mime is None or detected_mime not in ALLOWED_MIME_EXTENSIONS:
        raise ValidationAppError("Unsupported file type. Allowed: PDF, JPEG, PNG, WebP.")
    safe_name = sanitize_filename(filename)
    ext = Path(safe_name).suffix.lower()
    allowed_exts = ALLOWED_MIME_EXTENSIONS[detected_mime]
    if ext not in allowed_exts:
        ext = allowed_exts[0]
    return safe_name, detected_mime, ext


class StorageBackend(ABC):
    @abstractmethod
    def put_bytes(self, *, prefix: str, ext: str, content: bytes) -> tuple[str, str]:
        """Store bytes privately. Returns (storage_key, sha256_hex)."""

    @abstractmethod
    def get_bytes(self, storage_key: str) -> bytes:
        """Retrieve private object bytes."""

    @abstractmethod
    def delete(self, storage_key: str) -> None:
        """Delete private object if it exists."""


class LocalPrivateStorageBackend(StorageBackend):
    def __init__(self, root_dir: str) -> None:
        self._root = Path(root_dir).resolve()
        self._root.mkdir(parents=True, exist_ok=True)

    def _resolve_safe(self, storage_key: str) -> Path:
        candidate = (self._root / storage_key).resolve()
        if not str(candidate).startswith(str(self._root)):
            raise ValidationAppError("Invalid storage key.")
        return candidate

    def put_bytes(self, *, prefix: str, ext: str, content: bytes) -> tuple[str, str]:
        safe_prefix = re.sub(r"[^a-zA-Z0-9/_-]", "", prefix).strip("/")
        key = f"{safe_prefix}/{uuid.uuid4().hex}{ext}"
        target = self._resolve_safe(key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
        checksum = hashlib.sha256(content).hexdigest()
        return key, checksum

    def get_bytes(self, storage_key: str) -> bytes:
        target = self._resolve_safe(storage_key)
        if not target.is_file():
            raise NotFoundError("Document file not found.")
        return target.read_bytes()

    def delete(self, storage_key: str) -> None:
        target = self._resolve_safe(storage_key)
        if target.is_file():
            target.unlink()


class S3PrivateStorageBackend(StorageBackend):
    """S3-compatible private bucket backend (MinIO / AWS S3 / Cloudflare R2)."""

    def __init__(
        self,
        *,
        bucket: str,
        endpoint_url: str | None,
        access_key: str | None,
        secret_key: str | None,
        region: str,
    ) -> None:
        import boto3

        self._bucket = bucket
        self._client = boto3.client(
            "s3",
            endpoint_url=endpoint_url or None,
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
            region_name=region,
        )

    def put_bytes(self, *, prefix: str, ext: str, content: bytes) -> tuple[str, str]:
        safe_prefix = re.sub(r"[^a-zA-Z0-9/_-]", "", prefix).strip("/")
        key = f"{safe_prefix}/{uuid.uuid4().hex}{ext}"
        self._client.put_object(Bucket=self._bucket, Key=key, Body=content)
        return key, hashlib.sha256(content).hexdigest()

    def get_bytes(self, storage_key: str) -> bytes:
        try:
            obj = self._client.get_object(Bucket=self._bucket, Key=storage_key)
            return bytes(obj["Body"].read())
        except Exception as exc:
            raise NotFoundError("Document file not found.") from exc

    def delete(self, storage_key: str) -> None:
        self._client.delete_object(Bucket=self._bucket, Key=storage_key)


def get_storage_backend() -> StorageBackend:
    settings = get_settings()
    if settings.storage_backend == "s3":
        return S3PrivateStorageBackend(
            bucket=settings.s3_bucket,
            endpoint_url=settings.s3_endpoint_url,
            access_key=settings.s3_access_key,
            secret_key=settings.s3_secret_key,
            region=settings.s3_region,
        )
    return LocalPrivateStorageBackend(settings.local_storage_path)
