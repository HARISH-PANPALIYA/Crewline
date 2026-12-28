from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any
from uuid import UUID

from apps.api.src.core.config import get_settings
from apps.api.src.core.errors import ServiceUnavailableError


@dataclass(frozen=True)
class PaymentIntentResult:
    provider: str
    provider_intent_id: str
    client_secret: str | None
    status: str
    raw_metadata: dict[str, Any]


class PaymentProviderAdapter(ABC):
    """Integration boundary for real payment providers (e.g., Stripe, Razorpay)."""

    provider_name: str

    @abstractmethod
    def is_configured(self) -> bool:
        """Return True only when real provider credentials are present."""

    @abstractmethod
    def create_payment_intent(
        self,
        *,
        booking_id: UUID,
        amount_minor: int,
        currency_code: str,
        idempotency_key: str,
        metadata: dict[str, str],
    ) -> PaymentIntentResult:
        """Create a real payment intent with the configured provider."""

    @abstractmethod
    def verify_webhook_signature(self, *, payload: bytes, signature_header: str) -> dict[str, Any]:
        """Verify cryptographic webhook signature before processing financial events."""

    @abstractmethod
    def issue_refund(
        self, *, provider_intent_id: str, amount_minor: int, reason: str
    ) -> dict[str, Any]:
        """Issue a refund through the provider API."""


class UnconfiguredPaymentProvider(PaymentProviderAdapter):
    """Honest default adapter when no live/sandbox payment credentials are configured."""

    provider_name = "none"

    def is_configured(self) -> bool:
        return False

    def create_payment_intent(
        self,
        *,
        booking_id: UUID,
        amount_minor: int,
        currency_code: str,
        idempotency_key: str,
        metadata: dict[str, str],
    ) -> PaymentIntentResult:
        raise ServiceUnavailableError(
            "Online payments are not yet enabled. Configure a payment provider "
            "(Stripe or Razorpay) credentials and approved commission rules before processing payments.",
            code="payments_not_configured",
        )

    def verify_webhook_signature(self, *, payload: bytes, signature_header: str) -> dict[str, Any]:
        raise ServiceUnavailableError(
            "Payment webhooks are disabled until a provider is configured.",
            code="payments_not_configured",
        )

    def issue_refund(
        self, *, provider_intent_id: str, amount_minor: int, reason: str
    ) -> dict[str, Any]:
        raise ServiceUnavailableError(
            "Refunds are disabled until a payment provider is configured.",
            code="payments_not_configured",
        )


def get_payment_provider() -> PaymentProviderAdapter:
    settings = get_settings()
    if not settings.payments_enabled or settings.payment_provider == "none":
        return UnconfiguredPaymentProvider()
    raise ServiceUnavailableError(
        f"Payment provider adapter '{settings.payment_provider}' requires provider SDK credentials "
        "and webhook secret configuration before activation.",
        code="payment_adapter_pending_credentials",
    )
