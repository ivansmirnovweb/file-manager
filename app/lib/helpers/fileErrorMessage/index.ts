export const fileErrorMessage = (error: unknown): string => {
  if (
    error &&
    typeof error === "object" &&
    "data" in error &&
    error.data &&
    typeof error.data === "object" &&
    "message" in error.data &&
    typeof error.data.message === "string"
  )
    return error.data.message;
  return "Не удалось выполнить операцию. Попробуй снова.";
};
