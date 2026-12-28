import uuid

import pytest
from apps.api.src.core.errors import ConflictError, ForbiddenError, ValidationAppError
from apps.api.src.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    validate_password_strength,
    verify_password,
)
from apps.api.src.infrastructure.storage import sanitize_filename, validate_upload
from apps.api.src.modules.bookings.policies import assert_valid_transition
from apps.api.src.modules.matching.service import (
    DEFAULT_MATCHING_WEIGHTS,
    compute_normalized_score,
)


@pytest.mark.unit
def test_password_hashing_argon2id():
    hashed = hash_password("SecurePass!2026")
    assert hashed.startswith("$argon2id$")
    assert verify_password("SecurePass!2026", hashed) is True
    assert verify_password("WrongPass!2026", hashed) is False


@pytest.mark.unit
def test_password_strength_policy():
    assert validate_password_strength("ValidPass!9") == "ValidPass!9"
    with pytest.raises(ValueError):
        validate_password_strength("short1A")
    with pytest.raises(ValueError):
        validate_password_strength("alllowercase123")
    with pytest.raises(ValueError):
        validate_password_strength("NoDigitsHere!")


@pytest.mark.unit
def test_jwt_access_token_roundtrip():
    uid = uuid.uuid4()
    sid = uuid.uuid4()
    tok, ttl = create_access_token(user_id=uid, session_id=sid, roles=["customer"], email="a@b.co")
    assert ttl > 0
    payload = decode_access_token(tok)
    assert payload["sub"] == str(uid)
    assert payload["sid"] == str(sid)
    assert payload["roles"] == ["customer"]


@pytest.mark.unit
def test_upload_validation_magic_bytes():
    safe_name, mime, ext = validate_upload(
        "../../evil name.pdf", b"%PDF-1.7 fake body", 1024 * 1024
    )
    assert ".." not in safe_name
    assert mime == "application/pdf"
    assert ext == ".pdf"

    # Spoofed PDF extension containing plain text/script must be rejected
    with pytest.raises(ValidationAppError):
        validate_upload("payload.pdf", b"<script>alert(1)</script>", 1024 * 1024)

    # Oversized upload rejected
    with pytest.raises(ValidationAppError):
        validate_upload("big.pdf", b"%PDF-1.7" + b"0" * 2048, 1024)

    assert sanitize_filename("../../../etc/passwd") == "passwd"


@pytest.mark.unit
def test_matching_score_ranking():
    perfect = compute_normalized_score(
        weights=DEFAULT_MATCHING_WEIGHTS,
        matched_skill_count=2,
        requested_skill_count=2,
        distance_meters=0,
        max_radius_meters=10000,
        available_fit=True,
        average_rating=5.0,
        review_count=20,
        years_experience=12,
        is_verified=True,
    )
    far_partial = compute_normalized_score(
        weights=DEFAULT_MATCHING_WEIGHTS,
        matched_skill_count=1,
        requested_skill_count=2,
        distance_meters=9500,
        max_radius_meters=10000,
        available_fit=False,
        average_rating=3.0,
        review_count=2,
        years_experience=1,
        is_verified=False,
    )
    assert perfect.total_score > far_partial.total_score
    assert 0 <= perfect.total_score <= 100
    assert 0 <= far_partial.total_score <= 100


@pytest.mark.unit
def test_booking_state_machine_policies():
    assert_valid_transition("OFFERED", "ACCEPTED", "professional")
    assert_valid_transition("ACCEPTED", "IN_PROGRESS", "professional")
    assert_valid_transition("IN_PROGRESS", "COMPLETED", "professional")
    assert_valid_transition("REQUESTED", "CANCELLED", "customer")

    with pytest.raises(ConflictError):
        assert_valid_transition("REQUESTED", "COMPLETED", "customer")
    with pytest.raises(ConflictError):
        assert_valid_transition("CANCELLED", "ACCEPTED", "professional")
    with pytest.raises(ForbiddenError):
        assert_valid_transition("IN_PROGRESS", "COMPLETED", "customer")
    with pytest.raises(ForbiddenError):
        assert_valid_transition("OFFERED", "ACCEPTED", "customer")
