import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

const eslintConfig = defineConfig([
  ...nextVitals,
  // Bật kiểm tra biến/hàm chưa khai báo để bắt lỗi quên import trên toàn dự án
  {
    rules: {
      "no-undef": "error",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "dist/**",
    "tmp/**",
    "downloads/**",
    "docs/**",
    "assets/**",
    "data/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
