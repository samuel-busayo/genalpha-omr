import { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "GenAlpha OMR",
    short_name: "GenAlpha OMR",
    description: "Enterprise Optical Mark Recognition (OMR) & Institutional Assessment Portal by GenAlpha EdTech Solution LTD.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0f172a",
    icons: [
      {
        src: "/icon.png",
        sizes: "any",
        type: "image/png",
      },
    ],
  };
}
