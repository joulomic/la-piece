import { defineConfig } from "vite";

export default defineConfig({
  server: {
    proxy: {
      "/api": "http://127.0.0.1:5199",
    },
  },
  preview: {
    proxy: {
      "/api": "http://127.0.0.1:5199",
    },
  },
});
