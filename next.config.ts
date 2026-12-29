import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  webpack(config) {
    // 同一頁只換網址參數的連結點了不換頁（issue #18）：原因和這一行補了什麼寫在 loader 裡
    config.module.rules.push({
      test: /[\\/]next[\\/]dist[\\/]compiled[\\/]react-dom[\\/]cjs[\\/]react-dom-client\.production\.js$/,
      enforce: "pre",
      loader: path.resolve(__dirname, "lib/build/reactPingBackport.cjs"),
    });
    return config;
  },
};

export default nextConfig;
