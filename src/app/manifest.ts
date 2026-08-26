import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AI会議フォローアップエージェント",
    short_name: "Meeting Follow-up",
    description: "会議後のActionをHuman-in-the-loopで継続管理するAIエージェント",
    start_url: "/",
    display: "standalone",
    background_color: "#f3f5ef",
    theme_color: "#11241f",
    lang: "ja",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
