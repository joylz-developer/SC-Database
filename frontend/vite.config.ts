import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// https://vitejs.dev/config/ - ссылка на документацию Vite
export default defineConfig({
  plugins: [vue()],
  publicDir: "public",
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
      },
      "/save-bonus-data": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
      },
      "/save-materials-market-data": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
      },
    },
  },
});