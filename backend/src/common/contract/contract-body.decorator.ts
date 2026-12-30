import { Body, type PipeTransform } from '@nestjs/common';
import { throwHttpError } from '../errors/http-error.util';
import type { ApiSchemas } from './contract.types';
import {
  parseContractInput,
  validateResumeContent,
} from './contract-schema.util';

const SUPPORTED_CONTRACT_VERSION = 1;

/**
 * NestJS pipe that validates request bodies against OpenAPI component schemas
 * and enforces the current contract version.
 */
export class ContractValidationPipe<
  K extends keyof ApiSchemas,
> implements PipeTransform<unknown, ApiSchemas[K]> {
  constructor(private readonly schemaKey: K) {}

  transform(value: unknown): ApiSchemas[K] {
    const parsed = parseContractInput(this.schemaKey, value);
    if (
      'contract_version' in parsed &&
      parsed.contract_version !== SUPPORTED_CONTRACT_VERSION
    ) {
      throwHttpError(400, {
        code: 'CONTRACT_UNSUPPORTED',
        message: '简历格式不受支持，请检查文件内容',
      });
    }
    if ('content' in parsed) {
      const record = parsed as Record<string, unknown>;
      record.content = validateResumeContent(record.content);
    }
    return parsed;
  }
}

/**
 * Parameter decorator that parses and validates a JSON request body using
 * the specified OpenAPI component schema.
 */
export function ContractBody(schemaKey: keyof ApiSchemas): ParameterDecorator {
  return Body(new ContractValidationPipe(schemaKey));
}
