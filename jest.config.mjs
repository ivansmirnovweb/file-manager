/** @type {import("jest").Config} */
export default {
  testEnvironment: "node",
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          target: "ES2022",
          module: "CommonJS",
          moduleResolution: "Node",
          esModuleInterop: true,
          baseUrl: ".",
          paths: { "#shared/*": ["shared/*"] },
        },
      },
    ],
  },
  moduleNameMapper: { "^#shared/(.*)$": "<rootDir>/shared/$1" },
  testMatch: ["<rootDir>/**/*.test.ts"],
  collectCoverageFrom: [
    "server/modules/**/helpers/**/*.ts",
    "shared/schemas/**/*.ts",
    "app/lib/helpers/**/*.ts",
    "!**/*.test.ts",
  ],
  coverageReporters: ["text", "cobertura", "html"],
};
