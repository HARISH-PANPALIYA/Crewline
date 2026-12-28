import uuid

from apps.api.src.infrastructure.db import Base, TimestampMixin
from geoalchemy2 import Geography
from sqlalchemy import Boolean, CheckConstraint, ForeignKey, Index, Integer, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column


class ServiceArea(Base, TimestampMixin):
    __tablename__ = "service_areas"
    __table_args__ = (
        CheckConstraint("area_type IN ('RADIUS', 'POLYGON')", name="area_type_valid"),
        CheckConstraint(
            "(area_type = 'RADIUS' AND center_point IS NOT NULL AND radius_meters IS NOT NULL "
            "AND radius_meters > 0 AND radius_meters <= 200000 AND boundary IS NULL) OR "
            "(area_type = 'POLYGON' AND boundary IS NOT NULL)",
            name="geometry_consistent",
        ),
        Index("ix_service_areas_center_gist", "center_point", postgresql_using="gist"),
        Index("ix_service_areas_boundary_gist", "boundary", postgresql_using="gist"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    professional_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("professional_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    area_type: Mapped[str] = mapped_column(String(16), nullable=False, default="RADIUS")
    center_point: Mapped[object | None] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=True
    )
    radius_meters: Mapped[int | None] = mapped_column(Integer, nullable=True)
    boundary: Mapped[object | None] = mapped_column(
        Geography(geometry_type="POLYGON", srid=4326, spatial_index=False), nullable=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
