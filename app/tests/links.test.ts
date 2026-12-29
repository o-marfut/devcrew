import { afterEach, describe, expect, it } from "vitest";
import {
  AliasTakenError,
  CODE_LENGTH,
  DevcrewError,
  InvalidUrlError,
  LinkNotFoundError,
  LinkStore,
  ValidationError,
  createLink,
  deleteLink,
  generateCode,
  listLinks,
  resolveLink,
} from "../index.js";

const CODE_RE = /^[a-zA-Z0-9]{7}$/;

function sequence(...codes: string[]): () => string {
  let i = 0;
  return () => codes[Math.min(i++, codes.length - 1)]!;
}

describe("generateCode", () => {
  it("returns 7 characters from [a-zA-Z0-9]", () => {
    for (let i = 0; i < 200; i++) {
      expect(generateCode()).toMatch(CODE_RE);
    }
    expect(CODE_LENGTH).toBe(7);
  });
});

describe("LinkStore.create", () => {
  it("creates a link with a generated code and timestamp", () => {
    const store = new LinkStore({ now: () => new Date("2026-01-02T03:04:05.000Z") });
    const link = store.create("https://example.com/path?q=1");

    expect(link.code).toMatch(CODE_RE);
    expect(link.url).toBe("https://example.com/path?q=1");
    expect(link.createdAt).toBe("2026-01-02T03:04:05.000Z");
  });

  it("returns a frozen link", () => {
    const link = new LinkStore().create("https://example.com");
    expect(Object.isFrozen(link)).toBe(true);
  });

  it("accepts http and trims surrounding whitespace", () => {
    const link = new LinkStore().create("  http://localhost:3000  ");
    expect(link.url).toBe("http://localhost:3000");
  });

  it("uses a custom code from opts", () => {
    const link = new LinkStore().create("https://example.com", { code: "Abc1234" });
    expect(link.code).toBe("Abc1234");
  });

  it.each(["not a url", "", "javascript:alert(1)", "ftp://example.com", "https://", "/relative"])(
    "rejects %j with InvalidUrlError",
    (url) => {
      const store = new LinkStore();
      expect(() => store.create(url)).toThrow(InvalidUrlError);
      expect(store.list()).toEqual([]);
    },
  );

  it("rejects a non-string url with InvalidUrlError", () => {
    expect(() => new LinkStore().create(42 as unknown as string)).toThrow(InvalidUrlError);
  });

  it.each(["short", "toolong12", "abc-123", "abc 123", "абвгдеж"])(
    "rejects custom code %j with ValidationError",
    (code) => {
      const err = captureError(() => new LinkStore().create("https://example.com", { code }));
      expect(err).toBeInstanceOf(ValidationError);
      expect((err as ValidationError).issues[0]).toMatch(/^code: /);
    },
  );

  it("rejects unknown option keys", () => {
    const opts = { code: "Abc1234", ttl: 5 } as unknown as { code: string };
    expect(() => new LinkStore().create("https://example.com", opts)).toThrow(ValidationError);
  });

  it("rejects a custom code that is already in use", () => {
    const store = new LinkStore();
    store.create("https://a.example", { code: "Abc1234" });
    expect(() => store.create("https://b.example", { code: "Abc1234" })).toThrow(/already in use/);
    expect(store.resolve("Abc1234").url).toBe("https://a.example");
  });

  it("retries code generation on collision", () => {
    const store = new LinkStore({ generateCode: sequence("aaaaaaa", "aaaaaaa", "bbbbbbb") });
    expect(store.create("https://a.example").code).toBe("aaaaaaa");
    expect(store.create("https://b.example").code).toBe("bbbbbbb");
  });

  it("gives up after too many collisions", () => {
    const store = new LinkStore({ generateCode: () => "aaaaaaa" });
    store.create("https://a.example");
    expect(() => store.create("https://b.example")).toThrow(/unique code/);
    expect(store.list()).toHaveLength(1);
  });
});

describe("LinkStore.resolve", () => {
  it("returns the link for a known code", () => {
    const store = new LinkStore();
    const link = store.create("https://example.com");
    expect(store.resolve(link.code)).toEqual(link);
  });

  it("throws LinkNotFoundError for an unknown code", () => {
    const err = captureError(() => new LinkStore().resolve("Zzzzzzz"));
    expect(err).toBeInstanceOf(LinkNotFoundError);
    expect(err).toMatchObject({ code: "LINK_NOT_FOUND", linkCode: "Zzzzzzz" });
  });

  it("throws ValidationError for a malformed code", () => {
    expect(() => new LinkStore().resolve("b@d")).toThrow(ValidationError);
  });
});

describe("LinkStore.list / delete / clear", () => {
  it("lists links in creation order", () => {
    const store = new LinkStore({ generateCode: sequence("aaaaaaa", "bbbbbbb") });
    store.create("https://a.example");
    store.create("https://b.example");
    expect(store.list().map((l) => l.code)).toEqual(["aaaaaaa", "bbbbbbb"]);
  });

  it("list returns a copy that does not affect the store", () => {
    const store = new LinkStore();
    store.create("https://example.com");
    store.list().pop();
    expect(store.list()).toHaveLength(1);
  });

  it("deletes a link", () => {
    const store = new LinkStore();
    const { code } = store.create("https://example.com");
    store.delete(code);
    expect(() => store.resolve(code)).toThrow(LinkNotFoundError);
    expect(store.list()).toEqual([]);
  });

  it("throws LinkNotFoundError when deleting an unknown code", () => {
    expect(() => new LinkStore().delete("Zzzzzzz")).toThrow(LinkNotFoundError);
  });

  it("throws ValidationError when deleting a malformed code", () => {
    expect(() => new LinkStore().delete("")).toThrow(ValidationError);
  });

  it("clear removes all links", () => {
    const store = new LinkStore();
    store.create("https://a.example");
    store.create("https://b.example");
    store.clear();
    expect(store.list()).toEqual([]);
  });

  it("stores are independent", () => {
    const a = new LinkStore();
    const b = new LinkStore();
    a.create("https://example.com");
    expect(b.list()).toEqual([]);
  });
});

describe("module API (default store)", () => {
  afterEach(() => {
    for (const link of listLinks()) deleteLink(link.code);
  });

  it("create → resolve → list → delete", () => {
    const link = createLink("https://example.com/docs");
    expect(resolveLink(link.code)).toEqual(link);
    expect(listLinks()).toEqual([link]);

    deleteLink(link.code);
    expect(listLinks()).toEqual([]);
    expect(() => resolveLink(link.code)).toThrow(LinkNotFoundError);
  });

  it("passes opts through", () => {
    expect(createLink("https://example.com", { code: "Custom1" }).code).toBe("Custom1");
  });
});

describe("errors", () => {
  it.each([
    [new LinkNotFoundError("Abc1234"), "LINK_NOT_FOUND", "LinkNotFoundError"],
    [new InvalidUrlError("nope"), "INVALID_URL", "InvalidUrlError"],
    [new ValidationError("bad"), "VALIDATION_ERROR", "ValidationError"],
  ])("%s has code %s and name %s", (err, code, name) => {
    expect(err).toBeInstanceOf(DevcrewError);
    expect(err).toBeInstanceOf(Error);
    expect(err.code).toBe(code);
    expect(err.name).toBe(name);
  });

  it("ValidationError defaults to no issues", () => {
    expect(new ValidationError("bad").issues).toEqual([]);
  });

  it("InvalidUrlError keeps the url and the zod cause", () => {
    const err = captureError(() => new LinkStore().create("nope"));
    expect(err).toMatchObject({ url: "nope" });
    expect((err as Error).cause).toBeDefined();
  });
});

function captureError(fn: () => unknown): unknown {
  try {
    fn();
  } catch (err) {
    return err;
  }
  throw new Error("Expected function to throw");
}

describe("alias option", () => {
  const url = "https://example.com";

  it("taken alias throws AliasTakenError and keeps the first link unchanged", () => {
    const store = new LinkStore();
    const first = store.create(url, { alias: "my-link" });
    const err = captureError(() => store.create("https://other.example.com", { alias: "my-link" }));
    expect(err).toBeInstanceOf(AliasTakenError);
    expect(err).toMatchObject({ code: "ALIAS_TAKEN", alias: "my-link" });
    expect(store.resolve("my-link")).toEqual(first);
    expect(store.list()).toHaveLength(1);
  });

  it("taken alias throws AliasTakenError (toThrow class check)", () => {
    const store = new LinkStore();
    store.create(url, { alias: "my-link" });
    expect(() => store.create(url, { alias: "my-link" })).toThrow(AliasTakenError);
  });

  it.each([
    ["too short", "ab"],
    ["33 characters", "a".repeat(33)],
    ["uppercase", "My-Link"],
    ["underscore", "my_link"],
    ["space", "my link"],
    ["empty string", ""],
  ])("invalid alias (%s) throws ValidationError", (_name, alias) => {
    expect(() => new LinkStore().create(url, { alias })).toThrow(ValidationError);
  });

  it("invalid alias reports an alias issue", () => {
    const err = captureError(() => new LinkStore().create(url, { alias: "ab" }));
    expect((err as ValidationError).issues[0]).toMatch(/^alias:/);
  });

  it("accepts boundary alias lengths 3 and 32", () => {
    const store = new LinkStore();
    expect(store.create(url, { alias: "abc" }).code).toBe("abc");
    expect(store.create(url, { alias: "a".repeat(32) }).code).toBe("a".repeat(32));
  });

  it("createLink with alias returns a link with code equal to the alias", () => {
    const link = createLink(url, { alias: "my-link" });
    expect(link.code).toBe("my-link");
    expect(resolveLink("my-link")).toEqual(link);
    deleteLink("my-link");
  });

  it("without alias the code is still generated", () => {
    expect(new LinkStore().create(url).code).toMatch(CODE_RE);
  });

  it("code together with alias throws ValidationError", () => {
    expect(() => new LinkStore().create(url, { code: "Custom1", alias: "my-link" })).toThrow(
      ValidationError,
    );
  });

  it("alias colliding with an existing 7-char code throws AliasTakenError", () => {
    const store = new LinkStore();
    store.create(url, { code: "abcdefg" });
    expect(() => store.create(url, { alias: "abcdefg" })).toThrow(AliasTakenError);
  });

  it("alias link can be deleted by alias", () => {
    const store = new LinkStore();
    store.create(url, { alias: "my-link" });
    store.delete("my-link");
    expect(() => store.resolve("my-link")).toThrow(LinkNotFoundError);
  });

  it("AliasTakenError extends DevcrewError", () => {
    const err = new AliasTakenError("x-y");
    expect(err).toBeInstanceOf(DevcrewError);
    expect(err.name).toBe("AliasTakenError");
  });
});
