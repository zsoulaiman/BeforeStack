/** @type {import('next').NextConfig} */

const nextConfig = {
  reactStrictMode: true,
  output: 'standalone', // Required for Docker deployment
  async redirects() {
    return ['/platform', '/enterprise-platform'].map(workspace => ({
      source: `${workspace}/meeting-notes`,
      destination: `${workspace}/integrations/meeting-notes`,
      permanent: false,
    }));
  },
  // Mark native / dynamic-import modules as external so Next.js does not try to
  // bundle them — they are still included in `.next/standalone/node_modules`
  // via outputFileTracing below, so the runtime image needs no extra copying.
  serverExternalPackages: [
    '@google-cloud/storage',
    'redis',
    'pdf-parse',
    'pdfjs-dist',
    'pg',
    'bcrypt',
    'nodemailer',
    'mammoth',
    'libreoffice-convert',
    'docxtemplater',
    'pizzip',
    'exceljs',
    'xlsx',
    'jspdf',
    'html2canvas',
    'html-to-image',
    'dom-to-image',
    'googleapis',
    'google-auth-library',
  ],
  // Force these into the standalone trace so the runtime container does NOT
  // need a full /app/node_modules. Required because some of these are loaded
  // dynamically (require) and node-file-trace can miss them.
  outputFileTracingIncludes: {
    '/**/*': [
      './node_modules/@google-cloud/storage/**/*',
      './node_modules/redis/**/*',
      './node_modules/pdf-parse/**/*',
      './node_modules/pdfjs-dist/**/*',
      './node_modules/pg/**/*',
      './node_modules/bcrypt/**/*',
      './node_modules/nodemailer/**/*',
      './node_modules/mammoth/**/*',
      './node_modules/docxtemplater/**/*',
      './node_modules/pizzip/**/*',
      './node_modules/exceljs/**/*',
      './node_modules/xlsx/**/*',
      './node_modules/jspdf/**/*',
      './node_modules/googleapis/**/*',
      './node_modules/google-auth-library/**/*',
    ],
  },
  eslint: {
    // Disable ESLint during production builds (for Docker)
    ignoreDuringBuilds: true,
  },
  typescript: {
    // Disable type checking during production builds (for Docker)
    ignoreBuildErrors: true,
  },
  images: {
    domains: ["localhost"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn.sanity.io",
        port: "",
      },
    ],
    // Disable optimization for SVG files to ensure they render correctly
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
};

module.exports = nextConfig;
