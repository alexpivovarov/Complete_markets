import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    reactStrictMode: true,
    webpack: (config) => {
        config.resolve = config.resolve || {};
        config.resolve.fallback = { fs: false, net: false, tls: false };
        config.externals = config.externals || [];
        if (Array.isArray(config.externals)) {
            config.externals.push("pino-pretty", "lokijs", "encoding");
        }
        return config;
    },
};

export default nextConfig;
