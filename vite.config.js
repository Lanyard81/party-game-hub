import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Change base to match your GitHub Pages repo name, e.g. '/party-game-hub/'
export default defineConfig({
  plugins: [react()],
  base: "/party-game-hub/",
});
