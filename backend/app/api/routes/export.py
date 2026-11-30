"""Export guest snapshots and owned resumes from their public print view."""

import asyncio
import re
from typing import Annotated, Any, Literal
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Response
from pypdfium2 import PdfiumError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, get_db_session, get_pdf_renderer
from app.api.routes.resumes import _assert_contract_version, _get_owned_active_resume
from app.core.security import TokenPayload
from app.infra.pdf_renderer import PdfRenderer
from app.infra.png_renderer import render_png_pages
from app.schemas.api_schemas import ExportSnapshotPdfRequest

router = APIRouter(tags=["export"])

_INVALID_FILENAME_RE = re.compile(r'[\\/:*?"<>|\x00-\x1f\x7f]+')
_MEDIA_TYPES = {
    "pdf": "application/pdf",
    "png": "image/png",
    "zip": "application/zip",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}
Renderer = Annotated[PdfRenderer, Depends(get_pdf_renderer)]
ExportFormat = Literal["pdf", "png", "docx"]


def _binary_response(*extensions: str) -> dict[int | str, dict[str, Any]]:
    return {
        200: {
            "content": {
                _MEDIA_TYPES[ext]: {"schema": {"type": "string", "format": "binary"}}
                for ext in extensions
            }
        }
    }


async def _download(
    snapshot: ExportSnapshotPdfRequest, renderer: PdfRenderer, file_format: ExportFormat
) -> Response:
    _assert_contract_version(snapshot.contract_version)
    public = snapshot.model_copy(update={"content": snapshot.content.for_public_view()})
    payload = public.model_dump(mode="json")
    extension: str = file_format
    if file_format == "docx":
        content = await renderer.render_resume_docx(payload=payload)
    else:
        content = await renderer.render_resume_pdf(payload=payload)
    if not content:
        raise HTTPException(status_code=500, detail="导出文件为空")
    if file_format == "png":
        try:
            content, extension = await asyncio.to_thread(render_png_pages, content)
        except (PdfiumError, ValueError, OSError) as exc:
            raise HTTPException(status_code=500, detail="PNG 转换失败，请重试") from exc

    title = _INVALID_FILENAME_RE.sub("_", snapshot.title).strip(" ._") or "cvory-resume"
    encoded = quote(f"{title}.{extension}", safe="")
    return Response(
        content=content,
        media_type=_MEDIA_TYPES[extension],
        headers={
            "Content-Disposition": f'attachment; filename="resume.{extension}"; '
            f"filename*=UTF-8''{encoded}",
            "Cache-Control": "no-store",
        },
    )


async def _owned_snapshot(
    resume_id: str,
    current_user: Annotated[TokenPayload, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> ExportSnapshotPdfRequest:
    resume = await _get_owned_active_resume(db, current_user.user_id, resume_id)
    return ExportSnapshotPdfRequest.model_validate(resume, from_attributes=True)


SavedSnapshot = Annotated[ExportSnapshotPdfRequest, Depends(_owned_snapshot)]


@router.post(
    "/export/pdf",
    summary="将当前简历导出为 A4 PDF",
    response_class=Response,
    responses=_binary_response("pdf"),
)
async def export_snapshot_pdf(body: ExportSnapshotPdfRequest, renderer: Renderer) -> Response:
    return await _download(body, renderer, "pdf")


@router.post(
    "/export/png",
    summary="将当前简历导出为 PNG，多页打包为 ZIP",
    response_class=Response,
    responses=_binary_response("png", "zip"),
)
async def export_snapshot_png(body: ExportSnapshotPdfRequest, renderer: Renderer) -> Response:
    return await _download(body, renderer, "png")


@router.post(
    "/export/docx",
    summary="将当前简历导出为可编辑的 Word 文档",
    response_class=Response,
    responses=_binary_response("docx"),
)
async def export_snapshot_docx(body: ExportSnapshotPdfRequest, renderer: Renderer) -> Response:
    return await _download(body, renderer, "docx")


@router.post(
    "/resumes/{resume_id}/export/pdf",
    summary="将云端简历导出为 A4 PDF",
    response_class=Response,
    responses=_binary_response("pdf"),
)
async def export_saved_resume_pdf(snapshot: SavedSnapshot, renderer: Renderer) -> Response:
    return await _download(snapshot, renderer, "pdf")


@router.post(
    "/resumes/{resume_id}/export/png",
    summary="将云端简历导出为 PNG，多页打包为 ZIP",
    response_class=Response,
    responses=_binary_response("png", "zip"),
)
async def export_saved_resume_png(snapshot: SavedSnapshot, renderer: Renderer) -> Response:
    return await _download(snapshot, renderer, "png")


@router.post(
    "/resumes/{resume_id}/export/docx",
    summary="将云端简历导出为可编辑的 Word 文档",
    response_class=Response,
    responses=_binary_response("docx"),
)
async def export_saved_resume_docx(snapshot: SavedSnapshot, renderer: Renderer) -> Response:
    return await _download(snapshot, renderer, "docx")
