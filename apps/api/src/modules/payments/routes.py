from datetime import datetime
from typing import Any
from uuid import UUID

from apps.api.src.core.config import get_settings
from apps.api.src.core.pagination import PageResponse
from apps.api.src.infrastructure.db import get_db
from apps.api.src.modules.identity.dependencies import CurrentUser, get_current_user, require_roles
from apps.api.src.modules.payments.models import Invoice, PaymentRecord
from apps.api.src.modules.payments.provider import get_payment_provider
from apps.api.src.modules.professionals.models import ProfessionalProfile
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, select
from sqlalchemy.orm import Session

router = APIRouter(prefix="/payments", tags=["Payments & Billing"])


class PaymentStatusResponse(BaseModel):
    enabled: bool
    provider: str
    currency: str
    platform_fee_bps: int
    message: str


class PaymentRecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    booking_id: UUID
    payer_id: UUID
    payee_professional_id: UUID
    provider: str
    amount_minor: int
    platform_fee_minor: int
    currency_code: str
    status: str
    created_at: datetime


class InvoiceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    invoice_number: str
    booking_id: UUID
    subtotal_minor: int
    tax_minor: int
    total_minor: int
    currency_code: str
    status: str
    issued_at: datetime


@router.get("/status", response_model=PaymentStatusResponse)
def payment_status() -> PaymentStatusResponse:
    settings = get_settings()
    provider = get_payment_provider() if settings.payments_enabled else None
    configured = bool(provider and provider.is_configured())
    return PaymentStatusResponse(
        enabled=settings.payments_enabled and configured,
        provider=settings.payment_provider,
        currency=settings.payment_currency,
        platform_fee_bps=settings.payment_platform_fee_bps,
        message=(
            "Payment provider is active."
            if settings.payments_enabled and configured
            else "Payments are not yet enabled. Provider credentials, commission rules, and sandbox webhook verification must be configured before real transactions can occur."
        ),
    )


@router.post("/intents", response_model=dict[str, Any])
def create_intent_boundary(
    booking_id: UUID,
    amount_minor: int = Query(..., gt=0),
    user: CurrentUser = Depends(require_roles("customer")),
) -> dict[str, Any]:
    settings = get_settings()
    provider = get_payment_provider()
    # Raises 503 ServiceUnavailableError honestly when unconfigured — never simulates paid state
    res = provider.create_payment_intent(
        booking_id=booking_id,
        amount_minor=amount_minor,
        currency_code=settings.payment_currency,
        idempotency_key=f"intent:{booking_id}:{user.id}",
        metadata={"customer_id": str(user.id), "booking_id": str(booking_id)},
    )
    return {"provider": res.provider, "intent_id": res.provider_intent_id, "status": res.status}


@router.get("/my", response_model=PageResponse[PaymentRecordOut])
def list_my_payments(
    role_scope: str = Query(default="customer", pattern=r"^(customer|professional)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PageResponse[PaymentRecordOut]:
    if role_scope == "professional":
        pro_id = db.execute(
            select(ProfessionalProfile.id).where(ProfessionalProfile.user_id == user.id)
        ).scalar_one_or_none()
        if pro_id is None:
            return PageResponse.build([], 0, page, page_size)
        cond = PaymentRecord.payee_professional_id == pro_id
    else:
        cond = PaymentRecord.payer_id == user.id

    total = db.execute(select(func.count(PaymentRecord.id)).where(cond)).scalar_one()
    rows = (
        db.execute(
            select(PaymentRecord)
            .where(cond)
            .order_by(PaymentRecord.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        .scalars()
        .all()
    )
    return PageResponse.build(
        [PaymentRecordOut.model_validate(r) for r in rows], total, page, page_size
    )


@router.get("/invoices/my", response_model=list[InvoiceOut])
def list_my_invoices(
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[InvoiceOut]:
    rows = (
        db.execute(
            select(Invoice)
            .where(Invoice.issued_to_user_id == user.id)
            .order_by(Invoice.issued_at.desc())
        )
        .scalars()
        .all()
    )
    return [InvoiceOut.model_validate(r) for r in rows]
