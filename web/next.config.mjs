/** @type {import('next').NextConfig} */
const nextConfig = {
  // Type errors fail the build (they used to be ignored).
  images: {
    unoptimized: true,
  },
  devIndicators: false,
}

export default nextConfig
