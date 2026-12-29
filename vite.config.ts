import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [
    react(),
    {
      name: "nexhem-component-notices",
      generateBundle() {
        const notices = [
          "src/vendor/NumberTicker-LICENSE.md",
          "src/vendor/Magnet-LICENSE.md",
          "node_modules/@fontsource-variable/inter/LICENSE",
          "node_modules/@fontsource-variable/dm-sans/LICENSE",
          "node_modules/@fontsource/jetbrains-mono/LICENSE",
          "node_modules/@ozymandiasthegreat/vad/LICENSE",
          "node_modules/@ozymandiasthegreat/vad/AUTHORS",
          "node_modules/@ozymandiasthegreat/vad/PATENTS",
        ];
        this.emitFile({
          type: "asset",
          fileName: "assets/component-notices.txt",
          source:
            "Aceternity UI — Spotlight, Background Beams, Hover Border Gradient and Text Hover Effect. Used in the finished application under https://ui.aceternity.com/licence. Copyright remains with the respective authors.\n\n" +
            notices
              .map(
                (file) =>
                  file +
                  "\n" +
                  readFileSync(file, "utf8").replaceAll("\r\n", "\n"),
              )
              .join("\n\n"),
        });
      },
    },
  ],
  build: { license: { fileName: "assets/third-party-licenses.md" } },
  server: { proxy: { "/api": "http://127.0.0.1:5000" } },
});
