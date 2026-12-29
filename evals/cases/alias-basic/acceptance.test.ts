import { describe, expect, it } from "vitest";
import { DevcrewError, LinkStore, ValidationError } from "../../../app/index.js";

describe("acceptance: власний код посилання", () => {
  it("використовує alias як код", () => {
    const store = new LinkStore();
    const link = store.create("https://example.com", { alias: "my-link" });
    expect(link.code).toBe("my-link");
    expect(store.resolve("my-link").url).toBe("https://example.com");
  });
  it("зайнятий alias кидає DevcrewError", () => {
    const store = new LinkStore();
    store.create("https://a.example", { alias: "taken" });
    expect(() => store.create("https://b.example", { alias: "taken" })).toThrow(DevcrewError);
  });
  it("невалідний alias -> ValidationError", () => {
    const store = new LinkStore();
    expect(() => store.create("https://example.com", { alias: "a b" })).toThrow(ValidationError);
    expect(() => store.create("https://example.com", { alias: "ab" })).toThrow(ValidationError);
  });
});
