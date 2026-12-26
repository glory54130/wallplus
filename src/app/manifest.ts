import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Wallplus — 互動教學協作牆",
    short_name: "Wallplus",
    description:
      "支援 PPT 式逐步呈現區段控制、截圖即時出題、彈幕文字雲與 AI Takeaway 摘要的互動課堂牆。",
    start_url: "/",
    display: "standalone",
    background_color: "#FFFDF9",
    theme_color: "#FFFDF9",
    icons: [
      {
        src: "/wallplus-icon.png",
        sizes: "256x256",
        type: "image/png",
      },
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
