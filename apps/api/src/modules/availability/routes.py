from datetime import UTC, datetime, time
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from apps.api.src.core.errors import NotFoundError
from apps.api.src.infrastructure.db import get_db
from apps.api.src.modules.availability.models import AvailabilityException, AvailabilityRule
from apps.api.src.modules.identity.dependencies import CurrentUser, require_roles
from apps.api.src.modules.professionals.models import ProfessionalProfile
from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

router = APIRouter(prefix="/availability", tags=["Availability"])


class AvailabilityRuleCreate(BaseModel):
    day_of_week: int = Field(ge=0, le=6)
    start_time: time
    end_time: time
    timezone: str = Field(default="UTC", max_length=64)
    is_active: bool = True

    @field_validator("timezone")
    @classmethod
    def check_tz(cls, v: str) -> str:
        try:
            ZoneInfo(v)
        except ZoneInfoNotFoundError as exc:
            raise ValueError(f"Unknown IANA timezone: {v}") from exc
        return v

    @model_validator(mode="after")
    def check_range(self) -> "AvailabilityRuleCreate":
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time.")
        return self


class AvailabilityRuleResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    professional_id: UUID
    day_of_week: int
    start_time: time
    end_time: time
    timezone: str
    is_active: bool


class AvailabilityExceptionCreate(BaseModel):
    starts_at: datetime
    ends_at: datetime
    exception_type: Literal["UNAVAILABLE", "EXTRA_AVAILABLE"] = "UNAVAILABLE"
    reason: str | None = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def check_range(self) -> "AvailabilityExceptionCreate":
        if self.ends_at <= self.starts_at:
            raise ValueError("ends_at must be after starts_at.")
        return self


class AvailabilityExceptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    professional_id: UUID
    starts_at: datetime
    ends_at: datetime
    exception_type: str
    reason: str | None


def is_professional_available(
    db: Session, professional_id: UUID, window_start: datetime, window_end: datetime
) -> bool:
    """Evaluate recurring weekly rules + explicit exceptions for a UTC window."""
    if window_start.tzinfo is None:
        window_start = window_start.replace(tzinfo=UTC)
    if window_end.tzinfo is None:
        window_end = window_end.replace(tzinfo=UTC)

    exceptions = (
        db.execute(
            select(AvailabilityException).where(
                AvailabilityException.professional_id == professional_id,
                AvailabilityException.starts_at < window_end,
                AvailabilityException.ends_at > window_start,
            )
        )
        .scalars()
        .all()
    )
    for exc in exceptions:
        if exc.exception_type == "UNAVAILABLE":
            return False
    for exc in exceptions:
        if (
            exc.exception_type == "EXTRA_AVAILABLE"
            and exc.starts_at <= window_start
            and exc.ends_at >= window_end
        ):
            return True

    rules = (
        db.execute(
            select(AvailabilityRule).where(
                AvailabilityRule.professional_id == professional_id,
                AvailabilityRule.is_active.is_(True),
            )
        )
        .scalars()
        .all()
    )
    if not rules:
        # No recurring schedule configured -> treat as not explicitly available for strict checks
        return False

    for rule in rules:
        tz = ZoneInfo(rule.timezone)
        local_start = window_start.astimezone(tz)
        local_end = window_end.astimezone(tz)
        if local_start.date() != local_end.date():
            continue
        if local_start.weekday() != rule.day_of_week:
            continue
        if rule.start_time <= local_start.time() and local_end.time() <= rule.end_time:
            return True
    return False


def _own_pro(db: Session, user_id: UUID) -> ProfessionalProfile:
    pro = db.execute(
        select(ProfessionalProfile).where(ProfessionalProfile.user_id == user_id)
    ).scalar_one_or_none()
    if pro is None:
        raise NotFoundError("Create your professional profile first.")
    return pro


@router.get("/rules", response_model=list[AvailabilityRuleResponse])
def list_my_rules(
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> list[AvailabilityRuleResponse]:
    pro = _own_pro(db, user.id)
    rows = (
        db.execute(
            select(AvailabilityRule)
            .where(AvailabilityRule.professional_id == pro.id)
            .order_by(AvailabilityRule.day_of_week, AvailabilityRule.start_time)
        )
        .scalars()
        .all()
    )
    return [AvailabilityRuleResponse.model_validate(r) for r in rows]


@router.post("/rules", response_model=AvailabilityRuleResponse, status_code=status.HTTP_201_CREATED)
def create_rule(
    payload: AvailabilityRuleCreate,
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> AvailabilityRuleResponse:
    pro = _own_pro(db, user.id)
    rule = AvailabilityRule(
        professional_id=pro.id,
        day_of_week=payload.day_of_week,
        start_time=payload.start_time,
        end_time=payload.end_time,
        timezone=payload.timezone,
        is_active=payload.is_active,
    )
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return AvailabilityRuleResponse.model_validate(rule)


@router.delete("/rules/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_rule(
    rule_id: UUID,
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> None:
    pro = _own_pro(db, user.id)
    rule = db.execute(
        select(AvailabilityRule).where(
            AvailabilityRule.id == rule_id, AvailabilityRule.professional_id == pro.id
        )
    ).scalar_one_or_none()
    if rule is None:
        raise NotFoundError("Availability rule not found.")
    db.delete(rule)
    db.commit()


@router.get("/exceptions", response_model=list[AvailabilityExceptionResponse])
def list_my_exceptions(
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> list[AvailabilityExceptionResponse]:
    pro = _own_pro(db, user.id)
    rows = (
        db.execute(
            select(AvailabilityException)
            .where(AvailabilityException.professional_id == pro.id)
            .order_by(AvailabilityException.starts_at.desc())
        )
        .scalars()
        .all()
    )
    return [AvailabilityExceptionResponse.model_validate(r) for r in rows]


@router.post(
    "/exceptions",
    response_model=AvailabilityExceptionResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_exception(
    payload: AvailabilityExceptionCreate,
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> AvailabilityExceptionResponse:
    pro = _own_pro(db, user.id)
    exc = AvailabilityException(
        professional_id=pro.id,
        starts_at=payload.starts_at,
        ends_at=payload.ends_at,
        exception_type=payload.exception_type,
        reason=payload.reason,
    )
    db.add(exc)
    db.commit()
    db.refresh(exc)
    return AvailabilityExceptionResponse.model_validate(exc)


@router.delete("/exceptions/{exception_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_exception(
    exception_id: UUID,
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> None:
    pro = _own_pro(db, user.id)
    exc = db.execute(
        select(AvailabilityException).where(
            AvailabilityException.id == exception_id,
            AvailabilityException.professional_id == pro.id,
        )
    ).scalar_one_or_none()
    if exc is None:
        raise NotFoundError("Availability exception not found.")
    db.delete(exc)
    db.commit()


@router.get("/professionals/{professional_id}", response_model=dict[str, list])
def get_public_availability(
    professional_id: UUID, db: Session = Depends(get_db)
) -> dict[str, list]:
    rules = (
        db.execute(
            select(AvailabilityRule)
            .where(
                AvailabilityRule.professional_id == professional_id,
                AvailabilityRule.is_active.is_(True),
            )
            .order_by(AvailabilityRule.day_of_week, AvailabilityRule.start_time)
        )
        .scalars()
        .all()
    )
    return {
        "rules": [AvailabilityRuleResponse.model_validate(r).model_dump(mode="json") for r in rules]
    }
