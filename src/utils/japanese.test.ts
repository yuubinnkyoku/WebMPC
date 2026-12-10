import { describe, expect, it } from "vitest";
import { joinJapanese } from "./japanese";

describe("joinJapanese", () => {
  it("attaches a particle directly to a Japanese name", () => {
    expect(joinJapanese("冬のセッション", "を削除")).toBe("冬のセッションを削除");
  });

  it("keeps one space after a Latin or numeric name", () => {
    expect(joinJapanese("Kick", "を削除")).toBe("Kick を削除");
    expect(joinJapanese("Take 2", "を削除")).toBe("Take 2 を削除");
  });

  it("looks through closing brackets to decide the boundary", () => {
    expect(joinJapanese("Kick (v2)", "を削除")).toBe("Kick (v2) を削除");
    expect(joinJapanese("Kick（大文字）", "を削除")).toBe("Kick（大文字）を削除");
  });

  it("trims trailing whitespace before joining", () => {
    expect(joinJapanese("冬のセッション  ", "を削除")).toBe("冬のセッションを削除");
  });
});
