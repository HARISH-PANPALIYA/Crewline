"""Central model registration so Alembic discovers every ORM table."""

from apps.api.src.infrastructure.db import Base
from apps.api.src.modules.admin import models as admin_models  # noqa: F401
from apps.api.src.modules.audit import models as audit_models  # noqa: F401
from apps.api.src.modules.availability import models as availability_models  # noqa: F401
from apps.api.src.modules.bookings import models as bookings_models  # noqa: F401
from apps.api.src.modules.catalog import models as catalog_models  # noqa: F401
from apps.api.src.modules.disputes import models as disputes_models  # noqa: F401
from apps.api.src.modules.identity import models as identity_models  # noqa: F401
from apps.api.src.modules.locations import models as locations_models  # noqa: F401
from apps.api.src.modules.notifications import models as notifications_models  # noqa: F401
from apps.api.src.modules.payments import models as payments_models  # noqa: F401
from apps.api.src.modules.professionals import models as professionals_models  # noqa: F401
from apps.api.src.modules.reviews import models as reviews_models  # noqa: F401

__all__ = ["Base"]
