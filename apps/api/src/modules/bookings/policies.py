from uuid import UUID

from apps.api.src.core.errors import ConflictError, ForbiddenError
from apps.api.src.modules.bookings.models import Booking
from apps.api.src.modules.identity.dependencies import CurrentUser

BOOKING_STATUSES = (
    "REQUESTED",
    "MATCHING",
    "OFFERED",
    "ACCEPTED",
    "IN_PROGRESS",
    "COMPLETED",
    "REJECTED",
    "CANCELLED",
    "EXPIRED",
    "DISPUTED",
)

# Explicit legal state transitions
ALLOWED_TRANSITIONS: dict[str, frozenset[str]] = {
    "REQUESTED": frozenset({"MATCHING", "OFFERED", "CANCELLED", "EXPIRED"}),
    "MATCHING": frozenset({"OFFERED", "CANCELLED", "EXPIRED"}),
    "OFFERED": frozenset({"ACCEPTED", "REJECTED", "CANCELLED", "EXPIRED", "MATCHING"}),
    "ACCEPTED": frozenset({"IN_PROGRESS", "CANCELLED", "DISPUTED"}),
    "IN_PROGRESS": frozenset({"COMPLETED", "DISPUTED", "CANCELLED"}),
    "COMPLETED": frozenset({"DISPUTED"}),
    "DISPUTED": frozenset({"COMPLETED", "CANCELLED"}),
    "REJECTED": frozenset({"MATCHING", "OFFERED", "CANCELLED"}),
    "CANCELLED": frozenset(),
    "EXPIRED": frozenset(),
}

# Which roles are allowed to trigger a given transition target
TRANSITION_ACTORS: dict[str, frozenset[str]] = {
    "MATCHING": frozenset({"system", "admin", "customer"}),
    "OFFERED": frozenset({"system", "admin", "customer"}),
    "ACCEPTED": frozenset({"professional"}),
    "REJECTED": frozenset({"professional"}),
    "IN_PROGRESS": frozenset({"professional", "admin"}),
    "COMPLETED": frozenset({"professional", "admin"}),
    "CANCELLED": frozenset({"customer", "professional", "admin"}),
    "EXPIRED": frozenset({"system", "admin"}),
    "DISPUTED": frozenset({"customer", "professional", "admin"}),
}


def resolve_actor_role(user: CurrentUser, booking: Booking, user_pro_id: UUID | None) -> str:
    if user.is_admin:
        return "admin"
    if booking.customer_id == user.id:
        return "customer"
    if user_pro_id is not None and booking.professional_id == user_pro_id:
        return "professional"
    return "unauthorized"


def assert_can_view_booking(
    user: CurrentUser,
    booking: Booking,
    user_pro_id: UUID | None,
    has_offer_for_pro: bool = False,
) -> None:
    if user.is_admin or booking.customer_id == user.id:
        return
    if user_pro_id is not None and (booking.professional_id == user_pro_id or has_offer_for_pro):
        return
    raise ForbiddenError("You do not have permission to view this booking.")


def assert_valid_transition(from_status: str, to_status: str, actor_role: str) -> None:
    if to_status not in ALLOWED_TRANSITIONS.get(from_status, frozenset()):
        raise ConflictError(
            f"Cannot transition booking from '{from_status}' to '{to_status}'.",
            code="invalid_booking_transition",
        )
    allowed_roles = TRANSITION_ACTORS.get(to_status, frozenset())
    if actor_role not in allowed_roles:
        raise ForbiddenError(
            f"Role '{actor_role}' is not permitted to transition a booking to '{to_status}'.",
            code="transition_forbidden",
        )
