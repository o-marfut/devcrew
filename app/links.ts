import { randomInt } from "node:crypto";
import { z } from "zod";
import { AliasTakenError, InvalidUrlError, LinkNotFoundError, ValidationError } from "./errors.js";

export const CODE_LENGTH = 7;
const CODE_ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const MAX_GENERATE_ATTEMPTS = 10;

const urlSchema = z.url({ protocol: /^https?$/ });
const codeSchema = z
  .string()
  .regex(/^[a-zA-Z0-9]{7}$/, `Code must be ${CODE_LENGTH} characters [a-zA-Z0-9]`);
const aliasSchema = z
  .string()
  .regex(/^[a-z0-9-]{3,32}$/, "Alias must be 3-32 characters [a-z0-9-]");
const createOptionsSchema = z
  .strictObject({ code: codeSchema.optional(), alias: aliasSchema.optional() })
  .refine((o) => o.code === undefined || o.alias === undefined, {
    message: "Pass either code or alias, not both",
  });

export interface Link {
  readonly code: string;
  readonly url: string;
  /** ISO 8601 timestamp. */
  readonly createdAt: string;
}

export interface CreateLinkOptions {
  /** Custom code instead of a generated one. */
  code?: string;
  /** Custom human-readable code, 3-32 characters [a-z0-9-]. Cannot be combined with `code`. */
  alias?: string;
}

export interface LinkStoreOptions {
  /** Code generator; replace it in tests to get predictable codes. */
  generateCode?: () => string;
  /** Clock; replace it in tests to get predictable timestamps. */
  now?: () => Date;
}

export function generateCode(): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

function issuesOf(error: z.ZodError): string[] {
  return error.issues.map((issue) =>
    issue.path.length > 0 ? `${issue.path.join(".")}: ${issue.message}` : issue.message,
  );
}

function parseCode(code: unknown): string {
  const result = codeSchema.or(aliasSchema).safeParse(code);
  if (!result.success) {
    throw new ValidationError("Invalid link code", issuesOf(result.error), {
      cause: result.error,
    });
  }
  return result.data;
}

/** In-memory link storage. Each instance is independent. */
export class LinkStore {
  readonly #links = new Map<string, Link>();
  readonly #generateCode: () => string;
  readonly #now: () => Date;

  constructor(options: LinkStoreOptions = {}) {
    this.#generateCode = options.generateCode ?? generateCode;
    this.#now = options.now ?? (() => new Date());
  }

  create(url: string, opts: CreateLinkOptions = {}): Link {
    const urlResult = urlSchema.safeParse(url);
    if (!urlResult.success) {
      throw new InvalidUrlError(String(url), { cause: urlResult.error });
    }

    const optsResult = createOptionsSchema.safeParse(opts);
    if (!optsResult.success) {
      throw new ValidationError("Invalid link options", issuesOf(optsResult.error), {
        cause: optsResult.error,
      });
    }

    const alias = optsResult.data.alias;
    if (alias !== undefined && this.#links.has(alias)) {
      throw new AliasTakenError(alias);
    }

    const code = alias ?? optsResult.data.code ?? this.#uniqueCode();
    if (this.#links.has(code)) {
      throw new ValidationError(`Code "${code}" is already in use`, [`code: already in use`]);
    }

    const link: Link = Object.freeze({
      code,
      url: urlResult.data,
      createdAt: this.#now().toISOString(),
    });
    this.#links.set(code, link);
    return link;
  }

  resolve(code: string): Link {
    const link = this.#links.get(parseCode(code));
    if (!link) throw new LinkNotFoundError(code);
    return link;
  }

  list(): Link[] {
    return [...this.#links.values()];
  }

  delete(code: string): void {
    if (!this.#links.delete(parseCode(code))) throw new LinkNotFoundError(code);
  }

  clear(): void {
    this.#links.clear();
  }

  #uniqueCode(): string {
    for (let attempt = 0; attempt < MAX_GENERATE_ATTEMPTS; attempt++) {
      const code = this.#generateCode();
      if (!this.#links.has(code)) return code;
    }
    throw new ValidationError(
      `Could not generate a unique code in ${MAX_GENERATE_ATTEMPTS} attempts`,
    );
  }
}

const defaultStore = new LinkStore();

/** Shortens `url` and returns the new link. */
export function createLink(url: string, opts?: CreateLinkOptions): Link {
  return defaultStore.create(url, opts);
}

/** Returns the link for `code`; throws LinkNotFoundError if there is none. */
export function resolveLink(code: string): Link {
  return defaultStore.resolve(code);
}

/** All links in creation order. */
export function listLinks(): Link[] {
  return defaultStore.list();
}

/** Deletes the link for `code`; throws LinkNotFoundError if there is none. */
export function deleteLink(code: string): void {
  defaultStore.delete(code);
}
