import { createSystem, defaultConfig, defineConfig } from "@chakra-ui/react";

const config = defineConfig({
  globalCss: {
    "*": {
      scrollbarWidth: "thin",
      scrollbarColor: "#CFC4B0 transparent",
    },
    "html, body": {
      bg: "#F5F1E8",
      color: "#1E1B18",
      fontFamily: "body",
      fontFeatureSettings: '"tnum" 1',
    },
  },
  theme: {
    tokens: {
      fonts: {
        heading: {
          value:
            '"Noto Serif SC", "Songti SC", "STSong", "SimSun", Georgia, serif',
        },
        body: {
          value:
            '"Noto Sans SC", -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif',
        },
        mono: {
          value:
            '"JetBrains Mono", "SF Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
        },
      },
      colors: {
        paper: {
          canvas: { value: "#F5F1E8" },
          sheet: { value: "#FFFDF9" },
          subtle: { value: "#EDE7DB" },
          hover: { value: "#F3EDE2" },
          border: { value: "#E2DACB" },
          borderStrong: { value: "#CFC4B0" },
        },
        ink: {
          primary: { value: "#1E1B18" },
          secondary: { value: "#5F5950" },
          muted: { value: "#968E81" },
        },
        vermilion: {
          50: { value: "#FBF0EE" },
          100: { value: "#F5DDD8" },
          500: { value: "#B83B2A" },
          600: { value: "#9E2F20" },
        },
      },
    },
  },
});

export const system = createSystem(defaultConfig, config);
