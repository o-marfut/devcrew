import { afterEach, describe, expect, it } from "vitest";
import {
  CODE_LENGTH,
  DevcrewError,
  InvalidUrlError,
  LinkExpiredError,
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
    expect(() => new LinkStore().resolve("bad")).toThrow(ValidationError);
  });
});

describe("link expiry", () => {
  const T0 = new Date("2026-01-01T00:00:00.000Z");
  const EXPIRES = new Date("2026-01-01T01:00:00.000Z");

  function clockedStore() {
    let current = T0;
    const store = new LinkStore({ now: () => current });
    return { store, setNow: (d: Date) => (current = d) };
  }

  it("rejects expiresAt in the past and stores nothing", () => {
    const { store } = clockedStore();
    const err = captureError(() =>
      store.create("https://example.com", { expiresAt: new Date("2025-12-31T23:59:59.000Z") }),
    );
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).issues).toEqual(["expiresAt: must be in the future"]);
    expect(store.list()).toEqual([]);
  });

  it("rejects expiresAt equal to now", () => {
    const { store } = clockedStore();
    expect(() => store.create("https://example.com", { expiresAt: T0 })).toThrow(ValidationError);
  });

  it("rejects an invalid Date and a non-Date value", () => {
    const { store } = clockedStore();
    expect(() => store.create("https://example.com", { expiresAt: new Date("nope") })).toThrow(
      ValidationError,
    );
    const bad = { expiresAt: "2030-01-01" } as unknown as { expiresAt: Date };
    expect(() => store.create("https://example.com", bad)).toThrow(ValidationError);
  });

  it("stores expiresAt as ISO 8601 and resolves before it", () => {
    const { store, setNow } = clockedStore();
    const link = store.create("https://example.com", { expiresAt: EXPIRES });
    expect(link.expiresAt).toBe("2026-01-01T01:00:00.000Z");
    setNow(new Date("2026-01-01T00:59:59.999Z"));
    expect(store.resolve(link.code)).toEqual(link);
  });

  it("throws LinkExpiredError once now reaches expiresAt", () => {
    const { store, setNow } = clockedStore();
    const link = store.create("https://example.com", { expiresAt: EXPIRES });

    setNow(EXPIRES);
    const err = captureError(() => store.resolve(link.code));
    expect(err).toBeInstanceOf(LinkExpiredError);
    expect(err).toMatchObject({
      code: "LINK_EXPIRED",
      linkCode: link.code,
      expiresAt: "2026-01-01T01:00:00.000Z",
    });

    setNow(new Date("2026-01-02T00:00:00.000Z"));
    expect(() => store.resolve(link.code)).toThrow(LinkExpiredError);
  });

  it("keeps expired links in the store", () => {
    const { store, setNow } = clockedStore();
    const link = store.create("https://example.com", { expiresAt: EXPIRES });
    setNow(EXPIRES);
    expect(store.list()).toEqual([link]);
  });

  it("accepts expiresAt one millisecond after now", () => {
    const { store, setNow } = clockedStore();
    const link = store.create("https://example.com", { expiresAt: new Date(T0.getTime() + 1) });
    expect(link.expiresAt).toBe("2026-01-01T00:00:00.001Z");
    expect(store.resolve(link.code)).toEqual(link);
    setNow(new Date(T0.getTime() + 1));
    expect(() => store.resolve(link.code)).toThrow(LinkExpiredError);
  });

  it.each([null, 1767225600000, "2030-01-01"])(
    "rejects non-Date expiresAt %j with an expiresAt issue",
    (value) => {
      const { store } = clockedStore();
      const opts = { expiresAt: value } as unknown as { expiresAt: Date };
      const err = captureError(() => store.create("https://example.com", opts));
      expect(err).toBeInstanceOf(ValidationError);
      expect((err as ValidationError).issues[0]).toMatch(/^expiresAt: /);
      expect(store.list()).toEqual([]);
    },
  );

  it("rejects an invalid Date with an expiresAt issue", () => {
    const { store } = clockedStore();
    const err = captureError(() =>
      store.create("https://example.com", { expiresAt: new Date("nope") }),
    );
    expect((err as ValidationError).issues[0]).toMatch(/^expiresAt: /);
  });

  it("does not affect links without expiresAt when the clock moves", () => {
    const { store, setNow } = clockedStore();
    const link = store.create("https://example.com");
    setNow(new Date("2100-01-01T00:00:00.000Z"));
    expect(store.resolve(link.code)).toEqual(link);
  });

  it("expires only the link whose expiresAt was reached", () => {
    const { store, setNow } = clockedStore();
    const soon = store.create("https://a.example", { expiresAt: EXPIRES });
    const later = store.create("https://b.example", {
      expiresAt: new Date("2026-01-02T00:00:00.000Z"),
    });
    setNow(EXPIRES);
    expect(() => store.resolve(soon.code)).toThrow(LinkExpiredError);
    expect(store.resolve(later.code)).toEqual(later);
  });

  it("still throws LinkNotFoundError, not LinkExpiredError, for unknown codes", () => {
    const { store, setNow } = clockedStore();
    store.create("https://example.com", { expiresAt: EXPIRES });
    setNow(EXPIRES);
    expect(() => store.resolve("Zzzzzzz")).toThrow(LinkNotFoundError);
  });

  it("keeps the code of an expired link reserved", () => {
    const { store, setNow } = clockedStore();
    store.create("https://a.example", { code: "Abc1234", expiresAt: EXPIRES });
    setNow(EXPIRES);
    expect(() => store.create("https://b.example", { code: "Abc1234" })).toThrow(/already in use/);
  });

  it("deletes an expired link without error", () => {
    const { store, setNow } = clockedStore();
    const link = store.create("https://example.com", { expiresAt: EXPIRES });
    setNow(EXPIRES);
    store.delete(link.code);
    expect(() => store.resolve(link.code)).toThrow(LinkNotFoundError);
  });

  it("omits expiresAt when not given", () => {
    const { store } = clockedStore();
    expect(store.create("https://example.com")).not.toHaveProperty("expiresAt");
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

  it("passes expiresAt through", () => {
    const expiresAt = new Date(Date.now() + 60_000);
    const link = createLink("https://example.com", { expiresAt });
    expect(link.expiresAt).toBe(expiresAt.toISOString());
    expect(resolveLink(link.code)).toEqual(link);
  });
});

describe("errors", () => {
  it.each([
    [new LinkNotFoundError("Abc1234"), "LINK_NOT_FOUND", "LinkNotFoundError"],
    [new LinkExpiredError("Abc1234", "2026-01-01T00:00:00.000Z"), "LINK_EXPIRED", "LinkExpiredError"],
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
