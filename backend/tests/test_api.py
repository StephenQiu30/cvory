"""End-to-end async integration tests for the CVory FastAPI backend."""

import asyncio
import base64
import io
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any
from urllib.parse import quote
from zipfile import ZipFile

import pytest
from docx import Document
from httpx import ASGITransport, AsyncClient
from PIL import Image

from app.core.config import Settings
from app.core.contract import CVORY_CONTRACT_VERSION
from app.infra.database import DatabaseManager
from app.infra.storage import StoredAvatar, process_avatar_image
from app.main import create_app


class InMemoryRedis:
    """Minimal in-memory Redis double implementing RedisProtocol."""

    def __init__(self) -> None:
        self._store: dict[str, str] = {}

    async def ping(self) -> bool:
        return True

    async def exists(self, *names: str) -> int:
        return sum(1 for name in names if name in self._store)

    async def get(self, name: str) -> str | None:
        return self._store.get(name)

    async def set(self, name: str, value: str, *, ex: int | None = None) -> bool | None:
        _ = ex
        self._store[name] = value
        return True

    async def incr(self, name: str) -> int:
        next_val = int(self._store.get(name, "0")) + 1
        self._store[name] = str(next_val)
        return next_val

    async def expire(self, name: str, time: int) -> bool:
        _ = (name, time)
        return True

    async def delete(self, *names: str) -> int:
        removed = 0
        for name in names:
            if name in self._store:
                del self._store[name]
                removed += 1
        return removed

    async def aclose(self) -> None:
        return None


class FakeMailProvider:
    """Captures dispatched OTP codes for test assertions."""

    def __init__(self) -> None:
        self.sent: list[dict[str, Any]] = []

    async def send_otp_code(
        self,
        *,
        to_email: str,
        code: str,
        expires_in_minutes: int,
    ) -> None:
        self.sent.append(
            {
                "to_email": to_email,
                "code": code,
                "expires_in_minutes": expires_in_minutes,
            }
        )


class FakeAvatarStorage:
    """Runs real Pillow WebP validation/compression without calling external S3."""

    async def upload_avatar(self, *, user_id: str, raw_bytes: bytes) -> StoredAvatar:
        webp_bytes = process_avatar_image(raw_bytes)
        key = f"avatars/{user_id}/test.webp"
        return StoredAvatar(
            key=key,
            url=f"https://cdn.example.com/{key}",
            content_type="image/webp",
            size_bytes=len(webp_bytes),
        )


class FakePdfRenderer:
    """Records the public snapshot and produces small, real binary documents."""

    def __init__(self) -> None:
        self.last_payload: dict[str, Any] | None = None
        self.page_colors = ["red"]

    async def render_resume_pdf(self, *, payload: dict[str, Any]) -> bytes:
        self.last_payload = payload
        pages = [Image.new("RGB", (72, 72), color=color) for color in self.page_colors]
        with io.BytesIO() as buffer:
            pages[0].save(buffer, "PDF", save_all=True, append_images=pages[1:], resolution=72)
            return buffer.getvalue()

    async def render_resume_docx(self, *, payload: dict[str, Any]) -> bytes:
        self.last_payload = payload
        with io.BytesIO() as buffer:
            Document().save(buffer)
            return buffer.getvalue()

    async def close(self) -> None:
        return None


@pytest.fixture
async def test_env(
    tmp_path: Path,
) -> AsyncIterator[tuple[AsyncClient, FakeMailProvider, FakePdfRenderer]]:
    settings = Settings(
        app_env="test",
        database_url=f"sqlite+aiosqlite:///{tmp_path / 'cvory.sqlite3'}",
        jwt_access_secret="test-access-secret-min-32-chars!!",
        jwt_refresh_secret="test-refresh-secret-min-32-chars!",
    )
    db_manager = DatabaseManager(settings)
    redis_client = InMemoryRedis()
    mail_provider = FakeMailProvider()
    avatar_storage = FakeAvatarStorage()
    pdf_renderer = FakePdfRenderer()

    application = create_app(
        settings=settings,
        db_manager=db_manager,
        redis_client=redis_client,
        mail_provider=mail_provider,
        avatar_storage=avatar_storage,
        pdf_renderer=pdf_renderer,
    )

    async with application.router.lifespan_context(application):
        transport = ASGITransport(app=application)
        async with AsyncClient(transport=transport, base_url="http://testserver") as client:
            yield client, mail_provider, pdf_renderer


async def _login(client: AsyncClient, mail: FakeMailProvider, email: str) -> dict[str, Any]:
    send_resp = await client.post("/api/auth/otp/send", json={"email": email})
    assert send_resp.status_code == 200
    code = mail.sent[-1]["code"]
    verify_resp = await client.post("/api/auth/otp/verify", json={"email": email, "code": code})
    assert verify_resp.status_code == 200
    return verify_resp.json()


def _sample_content() -> dict[str, Any]:
    return {
        "basics": {
            "full_name": "林叙白",
            "phone": "13800001234",
            "email": "lin@example.com",
            "avatar_alignment": "hidden",
            "avatar_url": "https://example.com/private-portrait",
            "visible_optional_fields": ["degree"],
            "degree": "本科",
            "wechat": "private-contact",
            "target_role": "AI 应用开发工程师",
            "expected_city": "上海",
            "job_status": "在职-月内到岗",
            "custom_fields": [
                {"id": "cf-1", "label": "GitHub", "value": "github.com/sample", "visible": True},
                {"id": "cf-2", "label": "私有字段", "value": "private-value", "visible": False},
            ],
        },
        "style_overrides": {"font_size_pt": 11, "accent_color": "#171717"},
        "sections": [
            {
                "id": "sec-custom-1",
                "type": "custom",
                "title": "开源项目",
                "visible": True,
                "items": [
                    {
                        "id": "item-1",
                        "title": "CVory 简序",
                        "subtitle": "核心作者",
                        "start_month": "2026-01",
                        "is_current": True,
                        "content_html": (
                            "<p>支持<strong>自定义模块</strong>与 100% 一致 PDF 导出。</p>"
                        ),
                    }
                ],
            }
        ],
    }


async def test_health_and_openapi(
    test_env: tuple[AsyncClient, FakeMailProvider, FakePdfRenderer],
) -> None:
    client, _, _ = test_env
    assert (await client.get("/api/health")).status_code == 200
    assert (await client.get("/api/health/ready")).status_code == 200
    openapi = await client.get("/api/openapi.json")
    assert openapi.status_code == 200
    assert "/api/resumes/claim" in openapi.json()["paths"]


async def test_guest_imports_resume_content_without_an_account(
    test_env: tuple[AsyncClient, FakeMailProvider, FakePdfRenderer],
) -> None:
    client, _, _ = test_env
    imported = await client.post(
        "/api/resumes/import",
        files={"file": ("开发.txt", "林杉\n工作经历".encode(), "text/plain")},
    )
    assert imported.status_code == 200
    assert imported.json() == {"format": "txt", "text": "林杉\n工作经历"}
    wrong_format = await client.post(
        "/api/resumes/import", files={"file": ("备份.json", b"{}", "application/json")}
    )
    assert wrong_format.status_code == 415


async def test_guest_export_filenames_and_complete_png_pagination(
    test_env: tuple[AsyncClient, FakeMailProvider, FakePdfRenderer],
) -> None:
    client, _, renderer = test_env
    snapshot = {
        "title": "项目/简历",
        "template_id": "classic-single",
        "contract_version": CVORY_CONTRACT_VERSION,
        "content": _sample_content(),
    }
    for extension, mime in [
        ("pdf", "application/pdf"),
        ("png", "image/png"),
        ("docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    ]:
        result = await client.post(f"/api/export/{extension}", json=snapshot)
        assert result.status_code == 200
        assert result.headers["content-type"] == mime
        assert result.headers["cache-control"] == "no-store"
        assert result.headers["content-disposition"].endswith(quote(f"项目_简历.{extension}"))
        assert renderer.last_payload
        assert "private-" not in str(renderer.last_payload["content"])
        if extension == "png":
            with Image.open(io.BytesIO(result.content)) as image:
                assert (image.format, image.size) == ("PNG", (144, 144))

    renderer.page_colors = ["red", "blue"]
    multi = await client.post("/api/export/png", json=snapshot)
    assert multi.status_code == 200
    assert multi.headers["content-type"] == "application/zip"
    assert multi.headers["content-disposition"].endswith(quote("项目_简历.zip"))
    with ZipFile(io.BytesIO(multi.content)) as archive:
        assert archive.namelist() == ["page-01.png", "page-02.png"]
        for name, channel in zip(archive.namelist(), (0, 2), strict=True):
            with archive.open(name) as entry, Image.open(entry) as image:
                assert image.format == "PNG"
                pixel = image.getpixel((75, 75))
                assert isinstance(pixel, tuple) and pixel[channel] > 245


async def test_export_rejects_incompatible_snapshot_and_failed_rasterization(
    test_env: tuple[AsyncClient, FakeMailProvider, FakePdfRenderer],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, _, renderer = test_env
    snapshot = {
        "title": "草稿",
        "contract_version": 99,
        "template_id": "classic-single",
        "content": _sample_content(),
    }
    for ext in ("pdf", "png", "docx"):
        response = await client.post(f"/api/export/{ext}", json=snapshot)
        assert response.status_code == 400
        assert renderer.last_payload is None

    async def invalid_pdf(**_) -> bytes:
        return b"invalid PDF"

    monkeypatch.setattr(renderer, "render_resume_pdf", invalid_pdf)
    snapshot["contract_version"] = CVORY_CONTRACT_VERSION
    response = await client.post("/api/export/png", json=snapshot)
    assert response.status_code == 500
    assert response.json()["detail"] == "PNG 转换失败，请重试"


async def test_full_resume_lifecycle_auth_optimistic_lock_share_avatar_and_pdf(
    test_env: tuple[AsyncClient, FakeMailProvider, FakePdfRenderer],
) -> None:
    client, mail, pdf_renderer = test_env

    # 1. Auth OTP + cooldown + single-use + refresh rotation.
    alice = await _login(client, mail, "alice@163.com")
    bob = await _login(client, mail, "bob@163.com")
    alice_headers = {"Authorization": f"Bearer {alice['access_token']}"}
    bob_headers = {"Authorization": f"Bearer {bob['access_token']}"}

    cooldown_resp = await client.post("/api/auth/otp/send", json={"email": "alice@163.com"})
    assert cooldown_resp.status_code == 429

    # 2. Reject unsupported contract version (CASE-CV-11).
    bad_contract = await client.post(
        "/api/resumes",
        headers=alice_headers,
        json={
            "title": "旧契约",
            "template_id": "classic-single",
            "contract_version": 99,
            "content": _sample_content(),
        },
    )
    assert bad_contract.status_code == 400

    # 3. Idempotent guest draft claim (AC-CV-08).
    claim_payload = {
        "client_draft_id": "guest-draft-001",
        "title": "AI 应用开发工程师 · 上海",
        "template_id": "classic-single",
        "contract_version": CVORY_CONTRACT_VERSION,
        "content": _sample_content(),
    }
    claims = await asyncio.gather(
        *[
            client.post("/api/resumes/claim", headers=alice_headers, json=claim_payload)
            for _ in range(2)
        ]
    )
    assert all(claim.status_code == 200 for claim in claims)
    assert sorted(claim.json()["already_claimed"] for claim in claims) == [False, True]
    resume_id = claims[0].json()["resume"]["id"]
    assert claims[1].json()["resume"]["id"] == resume_id
    summaries = (await client.get("/api/resumes", headers=alice_headers)).json()["items"]
    assert len(summaries) == 1 and summaries[0]["id"] == resume_id
    assert summaries[0]["avatar_url"] == "" and "content" not in summaries[0]
    assert (await client.get("/api/resumes", headers=bob_headers)).json()["items"] == []

    claim_retry = await client.post("/api/resumes/claim", headers=alice_headers, json=claim_payload)
    assert claim_retry.status_code == 200
    assert claim_retry.json()["already_claimed"] is True
    assert claim_retry.json()["resume"]["id"] == resume_id

    # 4. Cross-account isolation.
    forbidden = await client.get(f"/api/resumes/{resume_id}", headers=bob_headers)
    assert forbidden.status_code == 403

    # 5. Optimistic locking on auto-save (PUT).
    save_ok = await client.put(
        f"/api/resumes/{resume_id}",
        headers=alice_headers,
        json={
            "title": "AI 应用开发工程师 · 终稿",
            "template_id": "compact-single",
            "contract_version": CVORY_CONTRACT_VERSION,
            "expected_version": 1,
            "content": _sample_content(),
        },
    )
    assert save_ok.status_code == 200
    assert save_ok.json()["version"] == 2

    save_stale = await client.put(
        f"/api/resumes/{resume_id}",
        headers=alice_headers,
        json={
            "title": "旧标签覆盖测试",
            "template_id": "compact-single",
            "contract_version": CVORY_CONTRACT_VERSION,
            "expected_version": 1,
            "content": _sample_content(),
        },
    )
    assert save_stale.status_code == 409

    # 6. Duplicate and owner-only JSON export.
    dup = await client.post(f"/api/resumes/{resume_id}/duplicate", headers=alice_headers, json={})
    assert dup.status_code == 201
    assert dup.json()["id"] != resume_id

    exported_json = await client.get(f"/api/resumes/{resume_id}/export/json", headers=alice_headers)
    assert exported_json.status_code == 200
    owner_basics = exported_json.json()["content"]["basics"]
    assert owner_basics["visible_optional_fields"] == ["degree"]
    assert owner_basics["wechat"] == "private-contact"
    assert owner_basics["custom_fields"][1]["value"] == "private-value"
    imported = await client.post(
        "/api/resumes/import",
        headers=alice_headers,
        json=exported_json.json(),
    )
    assert imported.status_code == 422

    # 7. Public read-only share toggle & access.
    share_on = await client.patch(
        f"/api/resumes/{resume_id}/share",
        headers=alice_headers,
        json={"enabled": True},
    )
    assert share_on.status_code == 200
    share_token = share_on.json()["share_token"]
    assert share_token

    public_resp = await client.get(f"/api/share/{share_token}")
    assert public_resp.headers["X-Robots-Tag"] == "noindex, nofollow, nosnippet"
    assert public_resp.status_code == 200
    assert public_resp.json()["title"] == "AI 应用开发工程师 · 终稿"
    public_basics = public_resp.json()["content"]["basics"]
    assert public_basics["degree"] == "本科"
    assert public_basics["wechat"] == public_basics["avatar_url"] == ""
    assert [item["id"] for item in public_basics["custom_fields"]] == ["cf-1"]
    assert "private-" not in public_resp.text

    # 8. Avatar upload (real Pillow PNG -> WebP).
    img_buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=(24, 24, 27)).save(img_buf, format="PNG")
    upload_ok = await client.post(
        "/api/uploads/avatar",
        headers=alice_headers,
        files={"file": ("avatar.png", img_buf.getvalue(), "image/png")},
    )
    assert upload_ok.status_code == 200
    assert upload_ok.json()["content_type"] == "image/webp"

    upload_bad = await client.post(
        "/api/uploads/avatar",
        headers=alice_headers,
        files={"file": ("bad.txt", b"not-an-image", "text/plain")},
    )
    assert upload_bad.status_code == 400

    # 9. Saved exports require ownership and omit hidden fields in every format.
    for ext, header in [("pdf", b"%PDF-"), ("png", b"\x89PNG"), ("docx", b"PK")]:
        url = f"/api/resumes/{resume_id}/export/{ext}"
        assert (await client.post(url, headers=bob_headers)).status_code == 403
        result = await client.post(url, headers=alice_headers)
        assert result.status_code == 200
        assert result.content.startswith(header)
        assert pdf_renderer.last_payload is not None
        assert pdf_renderer.last_payload["content"]["basics"] == public_basics

    # 10. Soft-delete invalidates share link and returns 410 Gone on re-read.
    del_resp = await client.delete(f"/api/resumes/{resume_id}", headers=alice_headers)
    assert del_resp.status_code == 200
    assert (await client.get(f"/api/share/{share_token}")).status_code == 404
    assert (await client.get(f"/api/resumes/{resume_id}", headers=alice_headers)).status_code == 410

    # 11. Logout blacklists access & refresh tokens.
    logout_resp = await client.post(
        "/api/auth/logout",
        headers=alice_headers,
        json={"refresh_token": alice["refresh_token"]},
    )
    assert logout_resp.status_code == 200
    assert (await client.get("/api/auth/me", headers=alice_headers)).status_code == 401
    assert (
        await client.post("/api/auth/refresh", json={"refresh_token": alice["refresh_token"]})
    ).status_code == 401


@pytest.mark.asyncio
async def test_concurrent_style_edits_preserve_winner_and_local_portrait(
    test_env: tuple[AsyncClient, FakeMailProvider, FakePdfRenderer],
) -> None:
    """Independent devices saving the same base version must receive one acknowledgement."""
    client, mail, _ = test_env
    session = await _login(client, mail, "editor@example.com")
    headers = {"Authorization": f"Bearer {session['access_token']}"}
    photo = io.BytesIO()
    Image.new("RGB", (80, 96), "#375341").save(photo, format="JPEG")
    avatar = "data:image/jpeg;base64," + base64.b64encode(photo.getvalue()).decode()
    content = _sample_content()
    content["basics"].update(avatar_url=avatar, avatar_alignment="left")
    payload = {
        "title": "格式验收",
        "contract_version": 1,
        "template_id": "classic-single",
        "content": content,
    }
    created = await client.post("/api/resumes", headers=headers, json=payload)
    assert created.status_code == 201
    summaries = (await client.get("/api/resumes", headers=headers)).json()["items"]
    assert summaries[0]["avatar_url"] == avatar
    url = f"/api/resumes/{created.json()['id']}"
    change = {**payload, "expected_version": created.json()["version"]}
    replies = await asyncio.gather(
        *[
            client.put(
                url,
                headers=headers,
                json={**change, "content": {**content, "style_overrides": {"font_size_pt": size}}},
            )
            for size in (9, 12)
        ]
    )
    assert sorted(reply.status_code for reply in replies) == [200, 409]
    winner = next(reply.json() for reply in replies if reply.status_code == 200)
    latest = (await client.get(url, headers=headers)).json()
    assert latest["version"] == winner["version"] == 2
    assert latest["content"]["style_overrides"] == winner["content"]["style_overrides"]
    assert latest["content"]["basics"]["avatar_url"] == avatar
