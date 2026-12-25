import next from "eslint-config-next";

const config = [
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts", "drizzle/**", "scripts/*.cjs"] },
  ...next,
  // Unduhan dari /api memakai <a> biasa karena bukan navigasi halaman.
  { rules: { "@next/next/no-img-element": "off", "@next/next/no-html-link-for-pages": "off" } },
];
export default config;
