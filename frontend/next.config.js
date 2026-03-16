/** @type {import('next').NextConfig} */
module.exports = {
  reactStrictMode: true,
  webpack: (c) => {
    c.resolve.fallback = { fs: false, net: false, tls: false };
    c.externals.push("pino-pretty", "encoding");
    return c;
  },
};
