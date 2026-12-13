import type { components } from '../../generated/api';

export type ApiSchemas = components['schemas'];
export type ResumeSnapshot = ApiSchemas['ExportSnapshotRequest'];
export type ResumeContent = ApiSchemas['ResumeContent'];

export interface JsonSchemaProperty {
  type?: string;
  default?: unknown;
  $ref?: string;
  anyOf?: Array<{
    type?: string;
    items?: {
      enum?: string[];
    };
  }>;
}

export interface JsonSchemaObject {
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
  additionalProperties?: boolean;
}

export interface OpenApiSpecification {
  openapi: string;
  info: Record<string, unknown>;
  paths: Record<string, Record<string, unknown>>;
  components: {
    schemas: Record<string, JsonSchemaObject>;
  };
}
