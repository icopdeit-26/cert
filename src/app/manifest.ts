import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "RTI CERT", short_name: "RTI CERT", description: "Pelatihan dan sertifikasi RTI Institute", start_url: "/masuk", display: "standalone", background_color: "#ffffff", theme_color: "#0b1f3a", lang: "id",
    icons: [{ src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" }] };
}
