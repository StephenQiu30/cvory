import Ajv from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { throwHttpError } from '../errors/http-error.util';
import type {
  ApiSchemas,
  JsonSchemaObject,
  ResumeContent,
  ResumeSnapshot,
} from './contract.types';
import { OPENAPI_SPECIFICATION } from './openapi.loader';

const DATA_JPEG_PREFIX = 'data:image/jpeg;base64,';
const MAX_AVATAR_URL_LENGTH = 512;

type OptionalBasicField = NonNullable<
  NonNullable<ResumeContent['basics']>['visible_optional_fields']
>[number];

function buildValidationSchemas(): Record<string, JsonSchemaObject> {
  const schemas = structuredClone(OPENAPI_SPECIFICATION.components.schemas);
  // Only named properties cross the API boundary. Apply defaults on a private copy.
  for (const schema of Object.values(schemas)) {
    if (!schema.properties) {
      continue;
    }
    schema.additionalProperties = false;
    for (const [name, field] of Object.entries(schema.properties)) {
      if (schema.required?.includes(name)) {
        continue;
      }
      if (field.type === 'array') {
        field.default = [];
      }
      if (field.anyOf?.some((choice) => choice.type === 'null')) {
        field.default = null;
      }
      if (field.$ref) {
        field.default = {};
      }
    }
  }
  return schemas;
}

const VALIDATION_SCHEMAS = buildValidationSchemas();

const AJV_INSTANCE = addFormats(
  new Ajv({
    useDefaults: true,
    strict: false,
    removeAdditional: true,
    ownProperties: true,
  })
);

AJV_INSTANCE.addSchema({ components: { schemas: VALIDATION_SCHEMAS } }, 'api');

const BASICS_PROPERTIES = VALIDATION_SCHEMAS.BasicsSection.properties;
const OPTIONAL_BASIC_FIELDS: OptionalBasicField[] = (BASICS_PROPERTIES
  ?.visible_optional_fields.anyOf?.[0]?.items?.enum ??
  []) as OptionalBasicField[];

/**
 * Validates and applies defaults to an input value against an OpenAPI component schema.
 */
export function parseContractInput<K extends keyof ApiSchemas>(
  schemaKey: K,
  value: unknown
): ApiSchemas[K] {
  const validate = AJV_INSTANCE.getSchema(
    `api#/components/schemas/${schemaKey}`
  );
  if (!validate) {
    throw new Error(`Unknown OpenAPI schema: ${schemaKey}`);
  }
  if (!validate(value)) {
    const firstError = validate.errors?.[0];
    const pathSegments = firstError
      ? firstError.instancePath.split('/').slice(1)
      : [];
    throwHttpError(422, [
      {
        loc: ['body', ...pathSegments],
        msg: firstError?.message ?? 'Invalid request payload',
        type: firstError?.keyword ?? 'validation',
      },
    ]);
  }
  return value as ApiSchemas[K];
}

/**
 * Normalizes and validates resume content including embedded JPEG data URLs.
 */
export function validateResumeContent(raw: unknown): ResumeContent {
  const parsed = parseContractInput('ResumeContent', structuredClone(raw));
  const avatarUrl = parsed.basics?.avatar_url ?? '';
  if (avatarUrl.startsWith(DATA_JPEG_PREFIX)) {
    const encoded = avatarUrl.slice(DATA_JPEG_PREFIX.length);
    const bytes = Buffer.from(encoded, 'base64');
    if (
      bytes.toString('base64') !== encoded ||
      bytes.subarray(0, 3).toString('hex') !== 'ffd8ff' ||
      bytes.subarray(-2).toString('hex') !== 'ffd9'
    ) {
      throwHttpError(422, '无效的 JPEG 头像');
    }
  } else if (avatarUrl.length > MAX_AVATAR_URL_LENGTH) {
    throwHttpError(422, '头像地址过长');
  }
  return parsed;
}

/**
 * Returns a copy of a resume snapshot stripped of hidden optional fields,
 * hidden avatars, hidden custom fields, and hidden sections.
 */
export function filterVisibleSnapshot(
  snapshot: ResumeSnapshot
): ResumeSnapshot {
  const doc = validateResumeContent(snapshot.content);
  const basics = doc.basics;
  if (basics) {
    for (const field of OPTIONAL_BASIC_FIELDS) {
      if (
        basics.visible_optional_fields &&
        !basics.visible_optional_fields.includes(field)
      ) {
        basics[field] = '';
      }
    }
    if (basics.avatar_alignment === 'hidden') {
      basics.avatar_url = '';
    }
    basics.custom_fields = (basics.custom_fields ?? []).filter(
      (item) => item.visible
    );
  }
  doc.sections = (doc.sections ?? []).filter((section) => section.visible);
  return { ...snapshot, content: doc };
}
