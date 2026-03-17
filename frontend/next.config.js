/** @type {import('next').NextConfig} */
module.exports = {
  reactStrictMode: true,
  experimental: {
    missingSuspenseWithCSRBailout: false,
  },
  webpack: (c) => {
    c.resolve.fallback = { fs: false, net: false, tls: false };
    c.externals.push("pino-pretty", "encoding");
    c.resolve.alias = {
      ...c.resolve.alias,
      "@react-native-async-storage/async-storage": false,
    };
    return c;
  },
};