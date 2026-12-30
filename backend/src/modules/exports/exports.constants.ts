export type ExportFormat = 'pdf' | 'png' | 'docx';
export type ExportFileExtension = 'pdf' | 'png' | 'zip' | 'docx';

export const EXPORT_MEDIA_TYPES: Record<ExportFileExtension, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  zip: 'application/zip',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

export interface RenderedArtifact {
  ext: ExportFileExtension;
  data: Buffer;
}
export const RENDER_TOPIC = 'cvory.render.metrics';
