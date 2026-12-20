import path from "node:path";
/** @type {import('next').NextConfig} */
// 정적 내보내기: out/ 폴더를 Cloudflare Pages(무료, 상업적 이용 가능)에 올린다.
const nextConfig = { reactStrictMode: true, output: "export", images: { unoptimized: true },
  webpack(config, { isServer, webpack }) {
    if (!isServer) {
      // Replace imports before Next resolves tsconfig paths.
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(/^@\/data\/worldV1$/, path.resolve("data/generated/client/world.js")),
        new webpack.NormalModuleReplacementPlugin(/^@\/data\/(placeSource|placeAttrs)$/, path.resolve("src/data/browserPlaces.ts")),
      );
    }
    return config;
  },
};
export default nextConfig;
