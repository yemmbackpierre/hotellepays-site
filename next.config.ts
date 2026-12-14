import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    output: 'standalone',
    trailingSlash: true,
    skipTrailingSlashRedirect: true,
    serverExternalPackages: ['node:sqlite'],
    allowedDevOrigins: [
        '*.europe-west1.run.app',
        '*.run.app',
        'localhost',
        '127.0.0.1',
    ],
    images: {
        unoptimized: true,
    },
};

export default nextConfig;
