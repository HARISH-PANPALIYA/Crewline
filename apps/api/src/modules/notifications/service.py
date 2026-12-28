import uuid
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from apps.api.src.core.errors import NotFoundError
from apps.api.src.core.pagination import PageResponse
from apps.api.src.infrastructure.db import get_db
from apps.api.src.modules.identity.dependencies import CurrentUser, get_current_user
from apps.api.src.modules.notifications.models import Notification, OutboxEvent
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, select
from sqlalchemy.orm import Session


def enqueue_outbox_event(
    db: Session,
    *,
    aggregate_type: str,
    aggregate_id: UUID,
    event_type: str,
    payload: dict[str, Any],
    dedup_key: str | None = None,
) -> OutboxEvent:
    event = OutboxEvent(
        aggregate_type=aggregate_type,
        aggregate_id=aggregate_id,
        event_type=event_type,
        dedup_key=dedup_key or f"{event_type}:{aggregate_id}:{uuid.uuid4().hex}",
        payload=payload,
        status="PENDING",
    )
    db.add(event)
    return event


def create_in_app_notification(
    db: Session,
    *,
    user_id: UUID,
    notification_type: str,
    title: str,
    body: str,
    data: dict[str, Any] | None = None,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        channel="IN_APP",
        notification_type=notification_type,
        title=title[:180],
        body=body,
        data=data or {},
        sent_at=datetime.now(UTC),
    )
    db.add(notif)
    return notif


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    channel: str
    notification_type: str
    title: str
    body: str
    data: dict[str, Any]
    read_at: datetime | None
    created_at: datetime


class UnreadCountResponse(BaseModel):
    unread_count: int


router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("", response_model=PageResponse[NotificationResponse])
def list_notifications(
    unread_only: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PageResponse[NotificationResponse]:
    stmt = select(Notification).where(Notification.user_id == current_user.id)
    count_stmt = select(func.count(Notification.id)).where(Notification.user_id == current_user.id)
    if unread_only:
        stmt = stmt.where(Notification.read_at.is_(None))
        count_stmt = count_stmt.where(Notification.read_at.is_(None))
    total = db.execute(count_stmt).scalar_one()
    rows = (
        db.execute(
            stmt.order_by(Notification.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        .scalars()
        .all()
    )
    return PageResponse.build(
        [NotificationResponse.model_validate(r) for r in rows], total, page, page_size
    )


@router.get("/unread-count", response_model=UnreadCountResponse)
def unread_count(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UnreadCountResponse:
    count = db.execute(
        select(func.count(Notification.id)).where(
            Notification.user_id == current_user.id, Notification.read_at.is_(None)
        )
    ).scalar_one()
    return UnreadCountResponse(unread_count=count)


@router.post("/{notification_id}/read", response_model=NotificationResponse)
def mark_read(
    notification_id: UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificationResponse:
    notif = db.execute(
        select(Notification).where(
            Notification.id == notification_id, Notification.user_id == current_user.id
        )
    ).scalar_one_or_none()
    if notif is None:
        raise NotFoundError("Notification not found.")
    if notif.read_at is None:
        notif.read_at = datetime.now(UTC)
        db.commit()
        db.refresh(notif)
    return NotificationResponse.model_validate(notif)


@router.post("/read-all", response_model=dict[str, int])
def mark_all_read(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, int]:
    now = datetime.now(UTC)
    rows = (
        db.execute(
            select(Notification).where(
                Notification.user_id == current_user.id, Notification.read_at.is_(None)
            )
        )
        .scalars()
        .all()
    )
    for row in rows:
        row.read_at = now
    db.commit()
    return {"marked_read": len(rows)}
