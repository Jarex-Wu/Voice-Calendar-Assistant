import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": new URL("./", import.meta.url).pathname
    }
  },
  test: {
    environment: "node",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    globalSetup: ["./tests/global-setup.ts"],
    fileParallelism: false,
    env: {
      DATABASE_URL: "file:./test.db",
      DEFAULT_LOCALE: "zh-CN",
      DEFAULT_TIMEZONE: "Asia/Shanghai",
      CALENDAR_PROVIDER: "mock",
      WEATHER_PROVIDER: "mock"
    },
    coverage: {
      reporter: ["text", "html"]
    }
  }
});
