import { HttpStatus } from '@nestjs/common';

// Domain errors carry an HTTP status and a stable `reason` code; the frontend
// translates the code into Portuguese. DomainErrorFilter does the mapping.
export abstract class DomainError extends Error {
  abstract readonly status: HttpStatus;
  abstract readonly reason: string;
}

export class InvalidApiKeyError extends DomainError {
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;
  readonly reason = 'invalid_api_key';
}

export class ProviderUnavailableError extends DomainError {
  readonly status = HttpStatus.BAD_GATEWAY;
  readonly reason = 'provider_unavailable';
}

export class ApiKeyRequiredError extends DomainError {
  readonly status = HttpStatus.BAD_REQUEST;
  readonly reason = 'api_key_required';
}
