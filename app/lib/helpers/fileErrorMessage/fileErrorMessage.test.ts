/// <reference types="jest" />

import { fileErrorMessage } from "./index";

describe("fileErrorMessage", () => {
  it("returns data.message", () => {
    const message = "999";
    const error = {
      data: {
        message,
      },
    };

    expect(fileErrorMessage(error)).toBe(message);
  });
  it("returns default message", () => {
    const error = "error";
    const defaultMessage = "Не удалось выполнить операцию. Попробуй снова.";

    expect(fileErrorMessage(error)).toBe(defaultMessage);
  });
});
