import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BioLongevity Labs — Research Peptides & Bioregulators",
    short_name: "BioLongevity",
    description:
      "USA-made, third-party HPLC-tested research peptides and bioregulators for laboratory investigation. Research use only.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#137fec",
    icons: [
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/favicon.png",
        sizes: "192x192",
        type: "image/png",
      },
    ],
  };
}
