// Self-hosted fonts (next/font/local).
//
// Previously these used `next/font/google`, which downloads the font files from
// fonts.gstatic.com AT BUILD TIME. Inside the Docker bridge network those TLS
// fetches fail/retry, which made `next build` hang for ~10-12 minutes. The font
// files are now vendored under ./fonts so the production build needs ZERO
// network access for fonts — fast and reproducible regardless of Docker/VPN.
//
// The CSS variable names (--font-inter / --font-poppins / --font-space-grotesk)
// are preserved so globals.css and Tailwind keep working unchanged.
import localFont from "next/font/local";

export const inter = localFont({
  src: "./fonts/inter.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-inter",
  fallback: ["system-ui", "arial"],
});

export const poppins = localFont({
  src: [
    { path: "./fonts/poppins-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/poppins-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/poppins-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/poppins-700.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  variable: "--font-poppins",
  fallback: ["system-ui", "arial"],
});

export const spaceGrotesk = localFont({
  src: "./fonts/space-grotesk.woff2",
  weight: "300 700",
  style: "normal",
  display: "swap",
  variable: "--font-space-grotesk",
  fallback: ["system-ui", "arial"],
});
