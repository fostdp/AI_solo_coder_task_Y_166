/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'http://localhost:3003/api/:path*'
      }
    ];
  },
  experimental: {
    forceSwcTransforms: true
  }
};

module.exports = nextConfig;
