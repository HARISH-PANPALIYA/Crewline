from typing import Any
from uuid import UUID

from apps.api.src.core.errors import NotFoundError, ValidationAppError
from apps.api.src.infrastructure.db import get_db
from apps.api.src.modules.identity.dependencies import CurrentUser, require_roles
from apps.api.src.modules.locations.models import ServiceArea
from apps.api.src.modules.professionals.models import ProfessionalProfile
from fastapi import APIRouter, Depends, status
from geoalchemy2.elements import WKTElement
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import select, text
from sqlalchemy.orm import Session


def validate_coordinates(lat: float, lng: float) -> None:
    if not (-90.0 <= lat <= 90.0):
        raise ValidationAppError("Latitude must be between -90 and 90.")
    if not (-180.0 <= lng <= 180.0):
        raise ValidationAppError("Longitude must be between -180 and 180.")


def point_wkt(lat: float, lng: float) -> WKTElement:
    validate_coordinates(lat, lng)
    return WKTElement(f"POINT({lng} {lat})", srid=4326)


def polygon_wkt(coords: list[list[float]]) -> WKTElement:
    """Build WGS84 polygon WKT from [[lng, lat], ...] ring, closing it if needed."""
    if len(coords) < 3:
        raise ValidationAppError("Polygon must contain at least 3 vertices.")
    ring = [[float(c[0]), float(c[1])] for c in coords]
    for lng, lat in ring:
        validate_coordinates(lat, lng)
    if ring[0] != ring[-1]:
        ring.append(ring[0])
    if len(ring) < 4:
        raise ValidationAppError("Closed polygon ring must have at least 4 coordinates.")
    coord_str = ", ".join(f"{lng} {lat}" for lng, lat in ring)
    return WKTElement(f"POLYGON(({coord_str}))", srid=4326)


class ServiceAreaCreate(BaseModel):
    label: str = Field(min_length=2, max_length=120)
    area_type: str = Field(default="RADIUS", pattern=r"^(RADIUS|POLYGON)$")
    center_lat: float | None = Field(default=None, ge=-90, le=90)
    center_lng: float | None = Field(default=None, ge=-180, le=180)
    radius_meters: int | None = Field(default=None, gt=0, le=200000)
    polygon_coordinates: list[list[float]] | None = None

    @model_validator(mode="after")
    def validate_shape(self) -> "ServiceAreaCreate":
        if self.area_type == "RADIUS":
            if self.center_lat is None or self.center_lng is None or self.radius_meters is None:
                raise ValueError("RADIUS area requires center_lat, center_lng, and radius_meters.")
        elif self.area_type == "POLYGON" and (
            not self.polygon_coordinates or len(self.polygon_coordinates) < 3
        ):
            raise ValueError("POLYGON area requires polygon_coordinates with >= 3 points.")
        return self


class ServiceAreaResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    professional_id: UUID
    label: str
    area_type: str
    center_lat: float | None = None
    center_lng: float | None = None
    radius_meters: int | None = None
    is_active: bool


class DistanceCheckRequest(BaseModel):
    from_lat: float = Field(ge=-90, le=90)
    from_lng: float = Field(ge=-180, le=180)
    to_lat: float = Field(ge=-90, le=90)
    to_lng: float = Field(ge=-180, le=180)


router = APIRouter(prefix="/locations", tags=["Locations & Service Areas"])


def _get_own_pro_profile(db: Session, user_id: UUID) -> ProfessionalProfile:
    pro = db.execute(
        select(ProfessionalProfile).where(ProfessionalProfile.user_id == user_id)
    ).scalar_one_or_none()
    if pro is None:
        raise NotFoundError("Create your professional profile before managing service areas.")
    return pro


def _serialize_area(db: Session, area: ServiceArea) -> ServiceAreaResponse:
    center_lat = None
    center_lng = None
    if area.center_point is not None:
        row = (
            db.execute(
                text(
                    "SELECT ST_Y(center_point::geometry) AS lat, ST_X(center_point::geometry) AS lng "
                    "FROM service_areas WHERE id = :id"
                ),
                {"id": area.id},
            )
            .mappings()
            .one()
        )
        center_lat = float(row["lat"])
        center_lng = float(row["lng"])
    return ServiceAreaResponse(
        id=area.id,
        professional_id=area.professional_id,
        label=area.label,
        area_type=area.area_type,
        center_lat=center_lat,
        center_lng=center_lng,
        radius_meters=area.radius_meters,
        is_active=area.is_active,
    )


@router.get("/service-areas", response_model=list[ServiceAreaResponse])
def list_my_service_areas(
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> list[ServiceAreaResponse]:
    pro = _get_own_pro_profile(db, user.id)
    areas = (
        db.execute(
            select(ServiceArea)
            .where(ServiceArea.professional_id == pro.id)
            .order_by(ServiceArea.created_at.desc())
        )
        .scalars()
        .all()
    )
    return [_serialize_area(db, a) for a in areas]


@router.post(
    "/service-areas", response_model=ServiceAreaResponse, status_code=status.HTTP_201_CREATED
)
def create_service_area(
    payload: ServiceAreaCreate,
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> ServiceAreaResponse:
    pro = _get_own_pro_profile(db, user.id)
    area = ServiceArea(
        professional_id=pro.id,
        label=payload.label.strip(),
        area_type=payload.area_type,
        center_point=(
            point_wkt(payload.center_lat, payload.center_lng)
            if payload.area_type == "RADIUS"
            and payload.center_lat is not None
            and payload.center_lng is not None
            else None
        ),
        radius_meters=payload.radius_meters if payload.area_type == "RADIUS" else None,
        boundary=(
            polygon_wkt(payload.polygon_coordinates)
            if payload.area_type == "POLYGON" and payload.polygon_coordinates
            else None
        ),
    )
    db.add(area)
    db.commit()
    db.refresh(area)
    return _serialize_area(db, area)


@router.delete("/service-areas/{area_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_service_area(
    area_id: UUID,
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> None:
    pro = _get_own_pro_profile(db, user.id)
    area = db.execute(
        select(ServiceArea).where(ServiceArea.id == area_id, ServiceArea.professional_id == pro.id)
    ).scalar_one_or_none()
    if area is None:
        raise NotFoundError("Service area not found.")
    db.delete(area)
    db.commit()


@router.post("/distance", response_model=dict[str, Any])
def calculate_distance(
    payload: DistanceCheckRequest, db: Session = Depends(get_db)
) -> dict[str, Any]:
    meters = db.execute(
        text(
            "SELECT ST_Distance("
            "ST_SetSRID(ST_MakePoint(:lng1, :lat1), 4326)::geography, "
            "ST_SetSRID(ST_MakePoint(:lng2, :lat2), 4326)::geography)"
        ),
        {
            "lng1": payload.from_lng,
            "lat1": payload.from_lat,
            "lng2": payload.to_lng,
            "lat2": payload.to_lat,
        },
    ).scalar_one()
    return {
        "distance_meters": round(float(meters), 2),
        "distance_km": round(float(meters) / 1000.0, 3),
    }
