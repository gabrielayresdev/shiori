import { HttpStatus } from '@nestjs/common';

// Domain errors carry an HTTP status and a stable `reason` code; the frontend
// translates the code into Portuguese. DomainErrorFilter does the mapping.
// `details` holds extra, non-sensitive fields sent along with the reason.
export abstract class DomainError extends Error {
  abstract readonly status: HttpStatus;
  abstract readonly reason: string;
  readonly details?: Record<string, unknown>;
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

// Bad scheme or port, an address blocked by the SSRF check, or a source link
// with no job id. The message is for logs only.
export class InvalidUrlError extends DomainError {
  readonly status = HttpStatus.BAD_REQUEST;
  readonly reason = 'invalid_url';
}

export class DuplicateApplicationError extends DomainError {
  readonly status = HttpStatus.CONFLICT;
  readonly reason = 'duplicate';
  readonly details: { applicationId: number };

  constructor(applicationId: number) {
    super(`application ${applicationId} already exists`);
    this.details = { applicationId };
  }
}

export class LlmNotConfiguredError extends DomainError {
  readonly status = HttpStatus.PRECONDITION_FAILED;
  readonly reason = 'llm_not_configured';
}

// 401/403/429/999, anti-bot challenge or authwall.
export class SourceBlockedError extends DomainError {
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;
  readonly reason = 'blocked';
}

// Too little useful text (usually a page rendered by JavaScript).
export class SourceEmptyError extends DomainError {
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;
  readonly reason = 'empty';
}

// 404/410.
export class SourceNotFoundError extends DomainError {
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;
  readonly reason = 'not_found';
}

// DNS, timeout, 5xx, not HTML, too large, too many redirects.
export class SourceUnreachableError extends DomainError {
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;
  readonly reason = 'unreachable';
}

// The LLM output failed validation after every retry, or the provider refused
// the text. The message holds only the attempt count and the failing paths or
// block reason, never the job text or the output.
// `details.text` returns the job text to its owner, so the manual form can
// still save it.
export class ExtractionFailedError extends DomainError {
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;
  readonly reason = 'extraction_failed';
  readonly details: { text: string };

  constructor(message: string, text: string) {
    super(message);
    this.details = { text };
  }
}

// The provider refused the saved model or project (404, FAILED_PRECONDITION).
export class LlmConfigInvalidError extends DomainError {
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;
  readonly reason = 'llm_config_invalid';
}

// 429/5xx/timeout/network error from the LLM provider during extraction.
export class LlmUnavailableError extends DomainError {
  readonly status = HttpStatus.BAD_GATEWAY;
  readonly reason = 'llm_unavailable';
}

// Missing or owned by another user: both answer 404, so ids don't leak.
export class ApplicationNotFoundError extends DomainError {
  readonly status = HttpStatus.NOT_FOUND;
  readonly reason = 'application_not_found';
}

// RF18: missing, in another application (or another user's), or the initial
// event, whose date is the job deadline. All answer 404.
export class EventNotFoundError extends DomainError {
  readonly status = HttpStatus.NOT_FOUND;
  readonly reason = 'event_not_found';
}

// Not in TRANSITIONS, the status changed meanwhile, or a non-user actor tried
// to undo a decision the user made. The message is for logs only.
export class InvalidTransitionError extends DomainError {
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;
  readonly reason = 'invalid_transition';
}

// Missing or owned by another user: both answer 404, so ids don't leak.
export class TodoNotFoundError extends DomainError {
  readonly status = HttpStatus.NOT_FOUND;
  readonly reason = 'todo_not_found';
}

// Missing or owned by another user: both answer 404, so ids don't leak.
export class ExperimentNotFoundError extends DomainError {
  readonly status = HttpStatus.NOT_FOUND;
  readonly reason = 'experiment_not_found';
}

// The variant isn't one of the experiment's, or, in a status change, the
// experiment is closed or belongs to another stage. The message is for logs only.
export class InvalidAssignmentError extends DomainError {
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;
  readonly reason = 'invalid_assignment';
}

// Missing or owned by another user: both answer 404, so ids don't leak.
export class McpKeyNotFoundError extends DomainError {
  readonly status = HttpStatus.NOT_FOUND;
  readonly reason = 'mcp_key_not_found';
}

// RF17: no Authorization header, not a Bearer key, or a key that doesn't
// exist (never created or revoked). The message is for logs only.
export class InvalidMcpKeyError extends DomainError {
  readonly status = HttpStatus.UNAUTHORIZED;
  readonly reason = 'invalid_mcp_key';
}

// RF12. Missing, or its application is another user's: both answer 404.
export class ContactNotFoundError extends DomainError {
  readonly status = HttpStatus.NOT_FOUND;
  readonly reason = 'contact_not_found';
}

// RF12: a PATCH that would leave a contact with no name, email or LinkedIn.
// Same reason as a body rejected by Zod. The message is for logs only.
export class InvalidContactError extends DomainError {
  readonly status = HttpStatus.BAD_REQUEST;
  readonly reason = 'invalid_body';
}
