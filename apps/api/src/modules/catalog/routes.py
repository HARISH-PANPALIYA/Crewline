from datetime import datetime
from uuid import UUID

from apps.api.src.core.errors import ConflictError, NotFoundError
from apps.api.src.infrastructure.db import get_db
from apps.api.src.modules.audit.service import record_audit_event
from apps.api.src.modules.catalog.models import Service, ServiceCategory, Skill
from apps.api.src.modules.identity.dependencies import CurrentUser, require_roles
from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

router = APIRouter(prefix="/services", tags=["Catalog & Services"])


class CategoryCreate(BaseModel):
    slug: str = Field(min_length=2, max_length=80, pattern=r"^[a-z0-9-]+$")
    name: str = Field(min_length=2, max_length=120)
    description: str = ""
    parent_id: UUID | None = None
    sort_order: int = 0


class CategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    parent_id: UUID | None
    slug: str
    name: str
    description: str
    sort_order: int
    is_active: bool
    created_at: datetime


class ServiceCreate(BaseModel):
    category_id: UUID
    slug: str = Field(min_length=2, max_length=100, pattern=r"^[a-z0-9-]+$")
    name: str = Field(min_length=2, max_length=140)
    description: str = ""
    requires_verification: bool = True
    default_duration_minutes: int = Field(default=60, gt=0, le=1440)


class ServiceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=140)
    description: str | None = None
    requires_verification: bool | None = None
    default_duration_minutes: int | None = Field(default=None, gt=0, le=1440)
    is_active: bool | None = None


class ServiceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    category_id: UUID
    category_name: str | None = None
    slug: str
    name: str
    description: str
    requires_verification: bool
    default_duration_minutes: int
    is_active: bool
    created_at: datetime


class SkillCreate(BaseModel):
    slug: str = Field(min_length=2, max_length=80, pattern=r"^[a-z0-9-]+$")
    name: str = Field(min_length=2, max_length=120)
    category_id: UUID | None = None


class SkillResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    slug: str
    name: str
    category_id: UUID | None
    is_active: bool


@router.get("/categories", response_model=list[CategoryResponse])
def list_categories(
    include_inactive: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> list[CategoryResponse]:
    stmt = select(ServiceCategory)
    if not include_inactive:
        stmt = stmt.where(ServiceCategory.is_active.is_(True))
    rows = (
        db.execute(stmt.order_by(ServiceCategory.sort_order, ServiceCategory.name)).scalars().all()
    )
    return [CategoryResponse.model_validate(r) for r in rows]


@router.post("/categories", response_model=CategoryResponse, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> CategoryResponse:
    exists = db.execute(
        select(ServiceCategory).where(ServiceCategory.slug == payload.slug)
    ).scalar_one_or_none()
    if exists is not None:
        raise ConflictError("A category with this slug already exists.")
    cat = ServiceCategory(
        slug=payload.slug,
        name=payload.name.strip(),
        description=payload.description.strip(),
        parent_id=payload.parent_id,
        sort_order=payload.sort_order,
    )
    db.add(cat)
    db.flush()
    record_audit_event(
        db,
        action="catalog.category_created",
        resource_type="service_category",
        resource_id=cat.id,
        actor_id=admin.id,
        actor_role="admin",
        after_state={"slug": cat.slug, "name": cat.name},
    )
    db.commit()
    db.refresh(cat)
    return CategoryResponse.model_validate(cat)


@router.get("", response_model=list[ServiceResponse])
def list_services(
    category_id: UUID | None = Query(default=None),
    q: str | None = Query(default=None, max_length=100),
    include_inactive: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> list[ServiceResponse]:
    stmt = select(Service)
    if not include_inactive:
        stmt = stmt.where(Service.is_active.is_(True))
    if category_id is not None:
        stmt = stmt.where(Service.category_id == category_id)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(Service.name.ilike(like) | Service.description.ilike(like))
    rows = db.execute(stmt.order_by(Service.name)).scalars().all()
    return [
        ServiceResponse(
            id=r.id,
            category_id=r.category_id,
            category_name=r.category.name if r.category else None,
            slug=r.slug,
            name=r.name,
            description=r.description,
            requires_verification=r.requires_verification,
            default_duration_minutes=r.default_duration_minutes,
            is_active=r.is_active,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.post("", response_model=ServiceResponse, status_code=status.HTTP_201_CREATED)
def create_service(
    payload: ServiceCreate,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> ServiceResponse:
    cat = db.execute(
        select(ServiceCategory).where(ServiceCategory.id == payload.category_id)
    ).scalar_one_or_none()
    if cat is None:
        raise NotFoundError("Service category not found.")
    exists = db.execute(select(Service).where(Service.slug == payload.slug)).scalar_one_or_none()
    if exists is not None:
        raise ConflictError("A service with this slug already exists.")
    svc = Service(
        category_id=payload.category_id,
        slug=payload.slug,
        name=payload.name.strip(),
        description=payload.description.strip(),
        requires_verification=payload.requires_verification,
        default_duration_minutes=payload.default_duration_minutes,
    )
    db.add(svc)
    db.flush()
    record_audit_event(
        db,
        action="catalog.service_created",
        resource_type="service",
        resource_id=svc.id,
        actor_id=admin.id,
        actor_role="admin",
        after_state={"slug": svc.slug, "name": svc.name},
    )
    db.commit()
    db.refresh(svc)
    return ServiceResponse(
        id=svc.id,
        category_id=svc.category_id,
        category_name=cat.name,
        slug=svc.slug,
        name=svc.name,
        description=svc.description,
        requires_verification=svc.requires_verification,
        default_duration_minutes=svc.default_duration_minutes,
        is_active=svc.is_active,
        created_at=svc.created_at,
    )


@router.patch("/{service_id}", response_model=ServiceResponse)
def update_service(
    service_id: UUID,
    payload: ServiceUpdate,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> ServiceResponse:
    svc = db.execute(select(Service).where(Service.id == service_id)).scalar_one_or_none()
    if svc is None:
        raise NotFoundError("Service not found.")
    for field in (
        "name",
        "description",
        "requires_verification",
        "default_duration_minutes",
        "is_active",
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(svc, field, val.strip() if isinstance(val, str) else val)
    record_audit_event(
        db,
        action="catalog.service_updated",
        resource_type="service",
        resource_id=svc.id,
        actor_id=admin.id,
        actor_role="admin",
    )
    db.commit()
    db.refresh(svc)
    return ServiceResponse(
        id=svc.id,
        category_id=svc.category_id,
        category_name=svc.category.name if svc.category else None,
        slug=svc.slug,
        name=svc.name,
        description=svc.description,
        requires_verification=svc.requires_verification,
        default_duration_minutes=svc.default_duration_minutes,
        is_active=svc.is_active,
        created_at=svc.created_at,
    )


@router.get("/skills", response_model=list[SkillResponse])
def list_skills(
    category_id: UUID | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[SkillResponse]:
    stmt = select(Skill).where(Skill.is_active.is_(True))
    if category_id is not None:
        stmt = stmt.where(Skill.category_id == category_id)
    rows = db.execute(stmt.order_by(Skill.name)).scalars().all()
    return [SkillResponse.model_validate(r) for r in rows]


@router.post("/skills", response_model=SkillResponse, status_code=status.HTTP_201_CREATED)
def create_skill(
    payload: SkillCreate,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> SkillResponse:
    exists = db.execute(select(Skill).where(Skill.slug == payload.slug)).scalar_one_or_none()
    if exists is not None:
        raise ConflictError("A skill with this slug already exists.")
    skill = Skill(slug=payload.slug, name=payload.name.strip(), category_id=payload.category_id)
    db.add(skill)
    db.flush()
    record_audit_event(
        db,
        action="catalog.skill_created",
        resource_type="skill",
        resource_id=skill.id,
        actor_id=admin.id,
        actor_role="admin",
        after_state={"slug": skill.slug, "name": skill.name},
    )
    db.commit()
    db.refresh(skill)
    return SkillResponse.model_validate(skill)
