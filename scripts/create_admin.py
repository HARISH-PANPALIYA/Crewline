"""Bootstrap an Administrator account safely (never hardcode admin credentials).

Usage (PowerShell):
    $env:ADMIN_EMAIL="admin@yourdomain.com"
    $env:ADMIN_PASSWORD="StrongPassword!123"
    $env:ADMIN_NAME="Platform Administrator"
    D:\\Crewline\\.venv\\Scripts\\python.exe scripts/create_admin.py
"""

import os
import sys
from datetime import UTC, datetime

from apps.api.src.core.security import hash_password, validate_password_strength
from apps.api.src.infrastructure.db import db_session_scope
from apps.api.src.modules.audit.service import record_audit_event
from apps.api.src.modules.identity.models import Role, User, UserRole
from sqlalchemy import func, select


def main() -> int:
    email = os.environ.get("ADMIN_EMAIL", "").strip().lower()
    password = os.environ.get("ADMIN_PASSWORD", "")
    full_name = os.environ.get("ADMIN_NAME", "Platform Administrator").strip()

    if not email or "@" not in email:
        print("Error: set ADMIN_EMAIL environment variable.", file=sys.stderr)
        return 1
    try:
        validate_password_strength(password)
    except ValueError as exc:
        print(f"Error: ADMIN_PASSWORD invalid: {exc}", file=sys.stderr)
        return 1

    with db_session_scope() as db:
        role = db.execute(select(Role).where(Role.code == "admin")).scalar_one_or_none()
        if role is None:
            print("Error: 'admin' role missing. Run Alembic migrations first.", file=sys.stderr)
            return 1

        existing = db.execute(
            select(User).where(func.lower(User.email) == email)
        ).scalar_one_or_none()
        if existing is not None:
            print(f"User '{email}' already exists. Ensuring admin role is attached.")
            has_role = db.execute(
                select(UserRole).where(UserRole.user_id == existing.id, UserRole.role_id == role.id)
            ).scalar_one_or_none()
            if has_role is None:
                db.add(UserRole(user_id=existing.id, role_id=role.id))
            return 0

        user = User(
            email=email,
            password_hash=hash_password(password),
            full_name=full_name,
            status="ACTIVE",
            email_verified_at=datetime.now(UTC),
        )
        db.add(user)
        db.flush()
        db.add(UserRole(user_id=user.id, role_id=role.id))
        record_audit_event(
            db,
            action="admin.bootstrapped",
            resource_type="user",
            resource_id=user.id,
            actor_id=user.id,
            actor_role="admin",
            after_state={"email": email},
        )
    print(f"Admin account '{email}' created successfully.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
