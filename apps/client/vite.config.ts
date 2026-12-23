import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // host: true — щоб телефони в тій самій Wi-Fi могли відкрити dev-сервер.
  server: {
    port: 5173,
    host: true,
    // API адмінки — на тому ж «походженні», щоб працювали куки сесії
    proxy: { "/api": "http://localhost:2567", "/where": "http://localhost:2567", "/golem": "http://localhost:2567", "/reverse": "http://localhost:2567" },
  },
});
