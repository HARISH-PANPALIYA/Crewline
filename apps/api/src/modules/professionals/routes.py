import re
from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from apps.api.src.core.config import get_settings
from apps.api.src.core.errors import (
    ForbiddenError,
    NotFoundError,
    ValidationAppError,
)
from apps.api.src.core.pagination import PageResponse
from apps.api.src.infrastructure.db import get_db
from apps.api.src.infrastructure.storage import get_storage_backend, validate_upload
from apps.api.src.modules.audit.service import record_audit_event
from apps.api.src.modules.catalog.models import Service, Skill
from apps.api.src.modules.identity.dependencies import CurrentUser, require_roles
from apps.api.src.modules.locations.routes import point_wkt
from apps.api.src.modules.notifications.service import enqueue_outbox_event
from apps.api.src.modules.professionals.models import (
    ProfessionalDocument,
    ProfessionalProfile,
    ProfessionalService,
    ProfessionalSkill,
    ProfessionalVerification,
)
from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, text
from sqlalchemy.orm import Session

router = APIRouter(prefix="/professionals", tags=["Professionals"])


class ProProfileUpsert(BaseModel):
    display_name: str = Field(min_length=2, max_length=160)
    headline: str = Field(default="", max_length=200)
    bio: str = Field(default="", max_length=4000)
    years_experience: int = Field(default=0, ge=0, le=80)
    is_accepting_bookings: bool = False
    city: str = Field(default="", max_length=120)
    region: str = Field(default="", max_length=120)
    country_code: str = Field(default="", max_length=2)
    base_lat: float | None = Field(default=None, ge=-90, le=90)
    base_lng: float | None = Field(default=None, ge=-180, le=180)


class ProSkillAttach(BaseModel):
    skill_id: UUID
    years_experience: int = Field(default=0, ge=0, le=80)
    proficiency: Literal["BASIC", "INTERMEDIATE", "ADVANCED", "EXPERT"] = "INTERMEDIATE"


class ProServiceUpsert(BaseModel):
    service_id: UUID
    pricing_model: Literal["HOURLY", "FIXED", "QUOTE"] = "HOURLY"
    base_rate_minor: int | None = Field(default=None, ge=0)
    currency_code: str | None = Field(default=None, min_length=3, max_length=3)
    notes: str = Field(default="", max_length=1000)
    is_active: bool = True


class ProSkillResponse(BaseModel):
    skill_id: UUID
    skill_name: str
    skill_slug: str
    years_experience: int
    proficiency: str


class ProServiceResponse(BaseModel):
    id: UUID
    service_id: UUID
    service_name: str
    service_slug: str
    pricing_model: str
    base_rate_minor: int | None
    currency_code: str | None
    notes: str
    is_active: bool


class ProDocumentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    verification_id: UUID
    document_type: str
    original_filename: str
    mime_type: str
    size_bytes: int
    uploaded_at: datetime


class ProVerificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    professional_id: UUID
    status: str
    submitted_at: datetime
    reviewed_at: datetime | None
    decision_notes: str | None
    documents: list[ProDocumentResponse]


class ProProfileResponse(BaseModel):
    id: UUID
    user_id: UUID
    display_name: str
    headline: str
    bio: str
    years_experience: int
    verification_status: str
    is_accepting_bookings: bool
    city: str
    region: str
    country_code: str
    average_rating: float
    review_count: int
    completed_booking_count: int
    base_lat: float | None = None
    base_lng: float | None = None
    skills: list[ProSkillResponse] = []
    services: list[ProServiceResponse] = []
    created_at: datetime
    updated_at: datetime


def _get_pro_for_user(db: Session, user_id: UUID) -> ProfessionalProfile:
    pro = db.execute(
        select(ProfessionalProfile).where(ProfessionalProfile.user_id == user_id)
    ).scalar_one_or_none()
    if pro is None:
        raise NotFoundError("Professional profile not found. Create one first.")
    return pro


def serialize_pro_profile(
    db: Session, pro: ProfessionalProfile, *, include_exact_coords: bool = False
) -> ProProfileResponse:
    lat = None
    lng = None
    if include_exact_coords and pro.base_location is not None:
        row = (
            db.execute(
                text(
                    "SELECT ST_Y(base_location::geometry) AS lat, ST_X(base_location::geometry) AS lng "
                    "FROM professional_profiles WHERE id = :id"
                ),
                {"id": pro.id},
            )
            .mappings()
            .one()
        )
        lat = float(row["lat"])
        lng = float(row["lng"])

    skill_ids = [ps.skill_id for ps in pro.skills]
    skill_map = {}
    if skill_ids:
        for s in db.execute(select(Skill).where(Skill.id.in_(skill_ids))).scalars().all():
            skill_map[s.id] = s

    svc_ids = [ps.service_id for ps in pro.services]
    svc_map = {}
    if svc_ids:
        for s in db.execute(select(Service).where(Service.id.in_(svc_ids))).scalars().all():
            svc_map[s.id] = s

    return ProProfileResponse(
        id=pro.id,
        user_id=pro.user_id,
        display_name=pro.display_name,
        headline=pro.headline,
        bio=pro.bio,
        years_experience=pro.years_experience,
        verification_status=pro.verification_status,
        is_accepting_bookings=pro.is_accepting_bookings,
        city=pro.city,
        region=pro.region,
        country_code=pro.country_code,
        average_rating=float(pro.average_rating or Decimal("0.00")),
        review_count=pro.review_count,
        completed_booking_count=pro.completed_booking_count,
        base_lat=lat,
        base_lng=lng,
        skills=[
            ProSkillResponse(
                skill_id=ps.skill_id,
                skill_name=skill_map[ps.skill_id].name if ps.skill_id in skill_map else "",
                skill_slug=skill_map[ps.skill_id].slug if ps.skill_id in skill_map else "",
                years_experience=ps.years_experience,
                proficiency=ps.proficiency,
            )
            for ps in pro.skills
        ],
        services=[
            ProServiceResponse(
                id=ps.id,
                service_id=ps.service_id,
                service_name=svc_map[ps.service_id].name if ps.service_id in svc_map else "",
                service_slug=svc_map[ps.service_id].slug if ps.service_id in svc_map else "",
                pricing_model=ps.pricing_model,
                base_rate_minor=ps.base_rate_minor,
                currency_code=ps.currency_code,
                notes=ps.notes,
                is_active=ps.is_active,
            )
            for ps in pro.services
        ],
        created_at=pro.created_at,
        updated_at=pro.updated_at,
    )


class ProStatusToggleRequest(BaseModel):
    is_accepting_bookings: bool


@router.patch("/me/status", response_model=ProProfileResponse)
def toggle_my_active_status(
    payload: ProStatusToggleRequest,
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> ProProfileResponse:
    """Toggle worker Active / Inactive status cleanly without resending full profile."""
    pro = _get_pro_for_user(db, user.id)
    before = pro.is_accepting_bookings
    pro.is_accepting_bookings = payload.is_accepting_bookings
    record_audit_event(
        db,
        action="professional.status_toggled",
        resource_type="professional_profile",
        resource_id=pro.id,
        actor_id=user.id,
        actor_role="professional",
        before_state={"is_accepting_bookings": before},
        after_state={"is_accepting_bookings": pro.is_accepting_bookings},
    )
    db.commit()
    db.refresh(pro)
    return serialize_pro_profile(db, pro, include_exact_coords=True)


class ProLiveLocationRequest(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    city: str | None = Field(default=None, max_length=120)


@router.patch("/me/location", response_model=ProProfileResponse)
def update_my_live_location(
    payload: ProLiveLocationRequest,
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> ProProfileResponse:
    """Update the worker's live GPS position in PostGIS for active job route tracking."""
    pro = _get_pro_for_user(db, user.id)
    pro.base_location = point_wkt(payload.lat, payload.lng)
    if payload.city and payload.city.strip():
        pro.city = payload.city.strip()
    db.commit()
    db.refresh(pro)
    return serialize_pro_profile(db, pro, include_exact_coords=True)


@router.get("/me", response_model=ProProfileResponse)
def get_my_profile(
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> ProProfileResponse:
    pro = _get_pro_for_user(db, user.id)
    return serialize_pro_profile(db, pro, include_exact_coords=True)


@router.put("/me", response_model=ProProfileResponse)
def upsert_my_profile(
    payload: ProProfileUpsert,
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> ProProfileResponse:
    pro = db.execute(
        select(ProfessionalProfile).where(ProfessionalProfile.user_id == user.id)
    ).scalar_one_or_none()
    if pro is None:
        pro = ProfessionalProfile(user_id=user.id, display_name=payload.display_name.strip())
        db.add(pro)
        action = "professional.profile_created"
    else:
        action = "professional.profile_updated"

    pro.display_name = payload.display_name.strip()
    pro.headline = payload.headline.strip()
    pro.bio = payload.bio.strip()
    pro.years_experience = payload.years_experience
    pro.is_accepting_bookings = payload.is_accepting_bookings
    pro.city = payload.city.strip()
    pro.region = payload.region.strip()
    pro.country_code = payload.country_code.strip().upper()

    if payload.base_lat is not None and payload.base_lng is not None:
        pro.base_location = point_wkt(payload.base_lat, payload.base_lng)

    db.flush()
    record_audit_event(
        db,
        action=action,
        resource_type="professional_profile",
        resource_id=pro.id,
        actor_id=user.id,
        actor_role="professional",
    )
    db.commit()
    db.refresh(pro)
    return serialize_pro_profile(db, pro, include_exact_coords=True)


@router.post("/me/skills", response_model=ProProfileResponse, status_code=status.HTTP_201_CREATED)
def add_my_skill(
    payload: ProSkillAttach,
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> ProProfileResponse:
    pro = _get_pro_for_user(db, user.id)
    skill = db.execute(select(Skill).where(Skill.id == payload.skill_id)).scalar_one_or_none()
    if skill is None:
        raise NotFoundError("Skill not found.")
    existing = db.execute(
        select(ProfessionalSkill).where(
            ProfessionalSkill.professional_id == pro.id,
            ProfessionalSkill.skill_id == payload.skill_id,
        )
    ).scalar_one_or_none()
    if existing is not None:
        existing.years_experience = payload.years_experience
        existing.proficiency = payload.proficiency
    else:
        db.add(
            ProfessionalSkill(
                professional_id=pro.id,
                skill_id=payload.skill_id,
                years_experience=payload.years_experience,
                proficiency=payload.proficiency,
            )
        )
    db.commit()
    db.refresh(pro)
    return serialize_pro_profile(db, pro, include_exact_coords=True)


@router.delete("/me/skills/{skill_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_my_skill(
    skill_id: UUID,
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> None:
    pro = _get_pro_for_user(db, user.id)
    row = db.execute(
        select(ProfessionalSkill).where(
            ProfessionalSkill.professional_id == pro.id,
            ProfessionalSkill.skill_id == skill_id,
        )
    ).scalar_one_or_none()
    if row is None:
        raise NotFoundError("Skill attachment not found.")
    db.delete(row)
    db.commit()


@router.post("/me/services", response_model=ProProfileResponse, status_code=status.HTTP_201_CREATED)
def upsert_my_service(
    payload: ProServiceUpsert,
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> ProProfileResponse:
    pro = _get_pro_for_user(db, user.id)
    svc = db.execute(
        select(Service).where(Service.id == payload.service_id, Service.is_active.is_(True))
    ).scalar_one_or_none()
    if svc is None:
        raise NotFoundError("Service not found or inactive.")
    if payload.pricing_model != "QUOTE" and payload.base_rate_minor is None:
        raise ValidationAppError("base_rate_minor is required for HOURLY and FIXED pricing.")
    existing = db.execute(
        select(ProfessionalService).where(
            ProfessionalService.professional_id == pro.id,
            ProfessionalService.service_id == payload.service_id,
        )
    ).scalar_one_or_none()
    settings = get_settings()
    currency = (payload.currency_code or settings.payment_currency).upper()
    if existing is not None:
        existing.pricing_model = payload.pricing_model
        existing.base_rate_minor = payload.base_rate_minor
        existing.currency_code = currency
        existing.notes = payload.notes.strip()
        existing.is_active = payload.is_active
    else:
        db.add(
            ProfessionalService(
                professional_id=pro.id,
                service_id=payload.service_id,
                pricing_model=payload.pricing_model,
                base_rate_minor=payload.base_rate_minor,
                currency_code=currency,
                notes=payload.notes.strip(),
                is_active=payload.is_active,
            )
        )
    db.commit()
    db.refresh(pro)
    return serialize_pro_profile(db, pro, include_exact_coords=True)


@router.delete("/me/services/{service_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_my_service(
    service_id: UUID,
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> None:
    pro = _get_pro_for_user(db, user.id)
    row = db.execute(
        select(ProfessionalService).where(
            ProfessionalService.professional_id == pro.id,
            ProfessionalService.service_id == service_id,
        )
    ).scalar_one_or_none()
    if row is None:
        raise NotFoundError("Offered service not found.")
    db.delete(row)
    db.commit()


@router.get("/me/verifications", response_model=list[ProVerificationResponse])
def list_my_verifications(
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> list[ProVerificationResponse]:
    pro = _get_pro_for_user(db, user.id)
    rows = (
        db.execute(
            select(ProfessionalVerification)
            .where(ProfessionalVerification.professional_id == pro.id)
            .order_by(ProfessionalVerification.submitted_at.desc())
        )
        .scalars()
        .all()
    )
    return [ProVerificationResponse.model_validate(r) for r in rows]


@router.post(
    "/me/verifications/documents",
    response_model=ProDocumentResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_verification_document(
    document_type: str = Form(...),
    file: UploadFile = File(...),
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> ProDocumentResponse:
    allowed_types = {"GOVERNMENT_ID", "LICENSE", "CERTIFICATION", "INSURANCE", "PORTFOLIO"}
    if document_type not in allowed_types:
        raise ValidationAppError(f"Invalid document_type. Must be one of {sorted(allowed_types)}.")

    pro = _get_pro_for_user(db, user.id)
    settings = get_settings()
    content = await file.read(settings.max_upload_size_bytes + 1)
    safe_name, mime_type, ext = validate_upload(
        file.filename or "document", content, settings.max_upload_size_bytes
    )

    verification = db.execute(
        select(ProfessionalVerification).where(
            ProfessionalVerification.professional_id == pro.id,
            ProfessionalVerification.status == "PENDING_REVIEW",
        )
    ).scalar_one_or_none()
    if verification is None:
        verification = ProfessionalVerification(professional_id=pro.id, status="PENDING_REVIEW")
        db.add(verification)
        db.flush()

    storage = get_storage_backend()
    storage_key, sha256 = storage.put_bytes(
        prefix=f"verification-docs/{pro.id}", ext=ext, content=content
    )

    doc = ProfessionalDocument(
        verification_id=verification.id,
        professional_id=pro.id,
        document_type=document_type,
        storage_key=storage_key,
        original_filename=safe_name,
        mime_type=mime_type,
        size_bytes=len(content),
        sha256_checksum=sha256,
    )
    db.add(doc)
    pro.verification_status = "PENDING_REVIEW"

    record_audit_event(
        db,
        action="professional.document_uploaded",
        resource_type="professional_document",
        resource_id=doc.id,
        actor_id=user.id,
        actor_role="professional",
        after_state={
            "document_type": document_type,
            "mime_type": mime_type,
            "size_bytes": len(content),
        },
    )
    enqueue_outbox_event(
        db,
        aggregate_type="professional_verification",
        aggregate_id=verification.id,
        event_type="verification.submitted",
        payload={"professional_id": str(pro.id), "verification_id": str(verification.id)},
    )
    db.commit()
    db.refresh(doc)
    return ProDocumentResponse.model_validate(doc)


@router.get("/documents/{document_id}/download")
def download_document(
    document_id: UUID,
    user: CurrentUser = Depends(require_roles("professional", "admin")),
    db: Session = Depends(get_db),
) -> Response:
    doc = db.execute(
        select(ProfessionalDocument).where(ProfessionalDocument.id == document_id)
    ).scalar_one_or_none()
    if doc is None:
        raise NotFoundError("Document not found.")
    if not user.is_admin:
        pro = _get_pro_for_user(db, user.id)
        if doc.professional_id != pro.id:
            raise ForbiddenError("You do not have permission to access this document.")

    data = get_storage_backend().get_bytes(doc.storage_key)
    record_audit_event(
        db,
        action="professional.document_downloaded",
        resource_type="professional_document",
        resource_id=doc.id,
        actor_id=user.id,
        actor_role=user.primary_role,
    )
    db.commit()
    safe_dl_name = re.sub(r'[^A-Za-z0-9._-]+', "_", doc.original_filename)[:120] or "document"
    return Response(
        content=data,
        media_type=doc.mime_type,
        headers={
            "Content-Disposition": f'attachment; filename="{safe_dl_name}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("", response_model=PageResponse[ProProfileResponse])
def list_public_professionals(
    q: str | None = Query(default=None, max_length=100),
    city: str | None = Query(default=None, max_length=100),
    verified_only: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
) -> PageResponse[ProProfileResponse]:
    from sqlalchemy import func

    stmt = select(ProfessionalProfile).where(ProfessionalProfile.verification_status != "SUSPENDED")
    count_stmt = select(func.count(ProfessionalProfile.id)).where(
        ProfessionalProfile.verification_status != "SUSPENDED"
    )
    if verified_only:
        stmt = stmt.where(ProfessionalProfile.verification_status == "VERIFIED")
        count_stmt = count_stmt.where(ProfessionalProfile.verification_status == "VERIFIED")
    if city:
        like_city = f"%{city.strip()}%"
        stmt = stmt.where(ProfessionalProfile.city.ilike(like_city))
        count_stmt = count_stmt.where(ProfessionalProfile.city.ilike(like_city))
    if q:
        like_q = f"%{q.strip()}%"
        cond = (
            ProfessionalProfile.display_name.ilike(like_q)
            | ProfessionalProfile.headline.ilike(like_q)
            | ProfessionalProfile.bio.ilike(like_q)
        )
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    total = db.execute(count_stmt).scalar_one()
    rows = (
        db.execute(
            stmt.order_by(
                ProfessionalProfile.verification_status.desc(),
                ProfessionalProfile.average_rating.desc(),
                ProfessionalProfile.created_at.desc(),
            )
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        .scalars()
        .all()
    )
    return PageResponse.build(
        [serialize_pro_profile(db, p, include_exact_coords=False) for p in rows],
        total,
        page,
        page_size,
    )


@router.get("/{professional_id}", response_model=ProProfileResponse)
def get_public_professional(
    professional_id: UUID,
    db: Session = Depends(get_db),
) -> ProProfileResponse:
    pro = db.execute(
        select(ProfessionalProfile).where(ProfessionalProfile.id == professional_id)
    ).scalar_one_or_none()
    if pro is None or pro.verification_status == "SUSPENDED":
        raise NotFoundError("Professional profile not found.")
    # Never leak exact home coordinates publicly
    return serialize_pro_profile(db, pro, include_exact_coords=False)
