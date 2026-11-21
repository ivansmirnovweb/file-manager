import type { Config } from "jest";

const config: Config = {
  testEnvironment: "node",
  testMatch: ["<rootDir>/**/*.test.ts"],
  testPathIgnorePatterns: ["/node_modules/", "<rootDir>/tests/e2e/"],
  transform: {
    "^.+\\.ts$": ["ts-jest", { tsconfig: "tsconfig.test.json" }],
  },
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/app/$1",
    "^~~/(.*)$": "<rootDir>/$1",
    "^#shared/(.*)$": "<rootDir>/shared/$1",
  },
  collectCoverageFrom: [
    "server/modules/**/helpers/**/*.ts",
    "shared/schemas/**/*.ts",
    "app/lib/helpers/**/*.ts",
    "!**/*.test.ts",
  ],
  coverageReporters: ["text", "cobertura", "html"],
};

export default config;
