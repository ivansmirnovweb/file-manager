export const httpClient = $fetch.create({
  baseURL: "/api",
  credentials: "same-origin",
  retry: 0,
});
