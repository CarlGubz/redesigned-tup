import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  // Read the shared root .env as well as frontend/.env
  const env = { ...loadEnv(mode, "..", ""), ...loadEnv(mode, ".", "") };
  const backend = env.VITE_DEV_API_PROXY || "http://localhost:8000";

  return {
    plugins: [react()],
    envDir: "..",
    server: {
      port: 5173,
      proxy: {
        "/api": { target: backend, changeOrigin: true },
        "/media": { target: backend, changeOrigin: true },
      },
    },
  };
});
