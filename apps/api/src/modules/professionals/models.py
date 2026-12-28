import uuid
from datetime import UTC, datetime
from decimal import Decimal

from apps.api.src.infrastructure.db import Base, TimestampMixin
from geoalchemy2 import Geography
from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship


class ProfessionalProfile(Base, TimestampMixin):
    __tablename__ = "professional_profiles"
    __table_args__ = (
        CheckConstraint(
            "verification_status IN ('UNVERIFIED', 'PENDING_REVIEW', 'VERIFIED', 'REJECTED', 'SUSPENDED')",
            name="verification_status_valid",
        ),
        CheckConstraint("years_experience >= 0", name="years_exp_non_neg"),
        CheckConstraint("average_rating >= 0 AND average_rating <= 5", name="avg_rating_range"),
        CheckConstraint("review_count >= 0", name="review_count_non_neg"),
        CheckConstraint("completed_booking_count >= 0", name="completed_count_non_neg"),
        Index("ix_professional_profiles_base_loc_gist", "base_location", postgresql_using="gist"),
        Index(
            "ix_professional_profiles_ver_accepting",
            "verification_status",
            "is_accepting_bookings",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    display_name: Mapped[str] = mapped_column(String(160), nullable=False)
    headline: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    bio: Mapped[str] = mapped_column(Text, nullable=False, default="")
    years_experience: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    verification_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="UNVERIFIED"
    )
    is_accepting_bookings: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    base_location: Mapped[object | None] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=True
    )
    city: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    region: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    country_code: Mapped[str] = mapped_column(String(2), nullable=False, default="")
    average_rating: Mapped[Decimal] = mapped_column(
        Numeric(3, 2), nullable=False, default=Decimal("0.00")
    )
    review_count: Mapped[int] = mapped_column(nullable=False, default=0)
    completed_booking_count: Mapped[int] = mapped_column(nullable=False, default=0)

    skills: Mapped[list["ProfessionalSkill"]] = relationship(
        back_populates="professional", cascade="all, delete-orphan", lazy="selectin"
    )
    services: Mapped[list["ProfessionalService"]] = relationship(
        back_populates="professional", cascade="all, delete-orphan", lazy="selectin"
    )


class ProfessionalSkill(Base):
    __tablename__ = "professional_skills"
    __table_args__ = (
        CheckConstraint("years_experience >= 0", name="pro_skill_years_non_neg"),
        CheckConstraint(
            "proficiency IN ('BASIC', 'INTERMEDIATE', 'ADVANCED', 'EXPERT')",
            name="pro_skill_prof_valid",
        ),
    )

    professional_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("professional_profiles.id", ondelete="CASCADE"),
        primary_key=True,
    )
    skill_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("skills.id", ondelete="RESTRICT"), primary_key=True
    )
    years_experience: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    proficiency: Mapped[str] = mapped_column(String(16), nullable=False, default="INTERMEDIATE")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=text("now()"),
        nullable=False,
    )

    professional: Mapped[ProfessionalProfile] = relationship(back_populates="skills")


class ProfessionalService(Base, TimestampMixin):
    __tablename__ = "professional_services"
    __table_args__ = (
        UniqueConstraint("professional_id", "service_id", name="uq_pro_service_pair"),
        CheckConstraint(
            "pricing_model IN ('HOURLY', 'FIXED', 'QUOTE')", name="pricing_model_valid"
        ),
        CheckConstraint("base_rate_minor IS NULL OR base_rate_minor >= 0", name="rate_non_neg"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    professional_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("professional_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    service_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("services.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    pricing_model: Mapped[str] = mapped_column(String(16), nullable=False, default="HOURLY")
    base_rate_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    currency_code: Mapped[str | None] = mapped_column(String(3), nullable=True)
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    professional: Mapped[ProfessionalProfile] = relationship(back_populates="services")


class ProfessionalVerification(Base):
    __tablename__ = "professional_verifications"
    __table_args__ = (
        CheckConstraint(
            "status IN ('PENDING_REVIEW', 'APPROVED', 'REJECTED', 'REVOKED')",
            name="verification_req_status_valid",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    professional_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("professional_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="PENDING_REVIEW")
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=text("now()"),
        nullable=False,
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    decision_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=text("now()"),
        nullable=False,
    )

    documents: Mapped[list["ProfessionalDocument"]] = relationship(
        back_populates="verification", lazy="selectin"
    )


class ProfessionalDocument(Base):
    __tablename__ = "professional_documents"
    __table_args__ = (
        CheckConstraint(
            "document_type IN ('GOVERNMENT_ID', 'LICENSE', 'CERTIFICATION', 'INSURANCE', 'PORTFOLIO')",
            name="doc_type_valid",
        ),
        CheckConstraint("size_bytes > 0", name="doc_size_positive"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    verification_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("professional_verifications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    professional_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("professional_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    document_type: Mapped[str] = mapped_column(String(24), nullable=False)
    storage_key: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    original_filename: Mapped[str] = mapped_column(String(160), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(80), nullable=False)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    sha256_checksum: Mapped[str] = mapped_column(String(64), nullable=False)
    uploaded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=text("now()"),
        nullable=False,
    )

    verification: Mapped[ProfessionalVerification] = relationship(back_populates="documents")
