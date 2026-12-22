import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { viteSingleFile } from "vite-plugin-singlefile"

// https://vite.dev/config/
// `vite build --mode single` produces one self-contained index.html that also
// opens straight from disk, like the original app's dist/index.html. That build
// keeps hash URLs (#sell); the normal build uses paths (/sell).
// To host under a sub-folder, build with BASE_PATH=/pos/ npm run build.
export default defineConfig(({ mode }) => ({
  base: mode === "single" ? "./" : (process.env.BASE_PATH ?? "/"),
  plugins: [react(), tailwindcss(), ...(mode === "single" ? [viteSingleFile()] : [])],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
  build: {
    // one bundle on purpose: a till app loads once and then runs all day
    chunkSizeWarningLimit: 1000,
    ...(mode === "single" ? { outDir: "dist-single" } : {}),
  },
}))
