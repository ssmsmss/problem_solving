import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "풀이노트",
    short_name: "풀이노트",
    description: "문제 풀기, 모의고사, 오답노트, 북마크",
    lang: "ko",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f6fa",
    theme_color: "#3b46c4",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
