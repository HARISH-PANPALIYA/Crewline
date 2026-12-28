from typing import Any
from uuid import UUID

from apps.api.src.core.logging import request_id_var
from apps.api.src.modules.audit.models import AuditLog
from sqlalchemy.orm import Session

_REDACTED_KEYS = {
    "password",
    "password_hash",
    "token",
    "token_hash",
    "access_token",
    "refresh_token",
    "csrf_token",
    "secret",
}


def _scrub(data: dict[str, Any] | None) -> dict[str, Any] | None:
    if data is None:
        return None
    cleaned: dict[str, Any] = {}
    for k, v in data.items():
        if k.lower() in _REDACTED_KEYS:
            cleaned[k] = "[REDACTED]"
        elif isinstance(v, dict):
            cleaned[k] = _scrub(v)
        elif isinstance(v, UUID):
            cleaned[k] = str(v)
        else:
            cleaned[k] = v
    return cleaned


def record_audit_event(
    db: Session,
    *,
    action: str,
    resource_type: str,
    resource_id: str | UUID | None = None,
    actor_id: UUID | None = None,
    actor_role: str | None = None,
    ip_address: str | None = None,
    before_state: dict[str, Any] | None = None,
    after_state: dict[str, Any] | None = None,
) -> AuditLog:
    req_id = request_id_var.get()
    entry = AuditLog(
        actor_id=actor_id,
        actor_role=actor_role,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id is not None else None,
        ip_address=ip_address,
        request_id=req_id if req_id != "-" else None,
        before_state=_scrub(before_state),
        after_state=_scrub(after_state),
    )
    db.add(entry)
    return entry
