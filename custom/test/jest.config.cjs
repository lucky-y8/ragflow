const path = require("node:path");

module.exports = {
  rootDir: path.resolve(__dirname, "../../web"),
  roots: [path.resolve(__dirname, "web")],
  modulePaths: ["<rootDir>/node_modules"],
  testEnvironment: "jsdom",
  transform: { "^.+\\.(ts|tsx|js|jsx)$": "<rootDir>/jest-esbuild-transformer.cjs" },
  moduleNameMapper: {
    "\\.(css|less|scss|sass)$": "<rootDir>/__mocks__/styleMock.js",
    "\\.(jpg|jpeg|png|gif|svg|webp)$": "<rootDir>/__mocks__/fileMock.js",
    "^@/routes$": "<rootDir>/__mocks__/routes.js",
    "^@custom/(.*)$": "<rootDir>/../custom/web/$1",
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  setupFilesAfterEnv: ["<rootDir>/jest-setup.ts"],
  testMatch: ["**/*.test.tsx"],
};
