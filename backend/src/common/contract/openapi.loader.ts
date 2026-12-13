import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { OpenApiSpecification } from './contract.types';

const OPENAPI_PATH = resolve(__dirname, '../../../openapi.json');

/**
 * Single source of truth for HTTP contract validation and API documentation.
 */
export const OPENAPI_SPECIFICATION = JSON.parse(
  readFileSync(OPENAPI_PATH, 'utf8')
) as OpenApiSpecification;
