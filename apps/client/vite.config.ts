import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // host: true — щоб телефони в тій самій Wi-Fi могли відкрити dev-сервер.
  server: { port: 5173, host: true },
});
