import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "2027 Personal Tracker",
    short_name: "2027 Tracker",
    description: "Private goal, training, running, steps, career, and life tracker.",
    start_url: "/today",
    display: "standalone",
    background_color: "#0b0d11",
    theme_color: "#1f4ed8",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icons/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
