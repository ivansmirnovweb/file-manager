/// <reference types="jest" />

import { formatBytes } from "./index";

describe("formatBytes", () => {
  it("returns 0 Б", () => {
    const res = formatBytes(0);
    expect(res).toBe("0 Б");
  });
  it("returns 1 KиБ", () => {
    const res = formatBytes(2 ** 10);
    expect(res).toBe("1 КиБ");
  });
});
