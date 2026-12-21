/** Base class for every error the app throws on purpose. `code` is stable and safe to match on. */
export class DevcrewError extends Error {
  readonly code: string;

  constructor(code: string, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
    this.code = code;
  }
}

export class LinkNotFoundError extends DevcrewError {
  readonly linkCode: string;

  constructor(linkCode: string) {
    super("LINK_NOT_FOUND", `Link "${linkCode}" not found`);
    this.linkCode = linkCode;
  }
}

export class LinkExpiredError extends DevcrewError {
  readonly linkCode: string;
  /** ISO 8601 timestamp. */
  readonly expiresAt: string;

  constructor(linkCode: string, expiresAt: string) {
    super("LINK_EXPIRED", `Link "${linkCode}" expired at ${expiresAt}`);
    this.linkCode = linkCode;
    this.expiresAt = expiresAt;
  }
}

export class InvalidUrlError extends DevcrewError {
  readonly url: string;

  constructor(url: string, options?: ErrorOptions) {
    super("INVALID_URL", `Invalid URL: "${url}". Only absolute http(s) URLs are allowed`, options);
    this.url = url;
  }
}

export class ValidationError extends DevcrewError {
  readonly issues: readonly string[];

  constructor(message: string, issues: readonly string[] = [], options?: ErrorOptions) {
    super("VALIDATION_ERROR", message, options);
    this.issues = issues;
  }
}
