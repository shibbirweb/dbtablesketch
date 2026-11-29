import "./global.css";

import { RootProvider } from "fumadocs-ui/provider/next";
import type { Metadata } from "next";
import { Dela_Gothic_One, Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import type { ReactNode } from "react";

import { basePath } from "@/lib/base-path";
import { cn } from "@/lib/utils";

// Fonts are downloaded at build time and served from this site: no requests to Google.
const bodyFont = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });
const headingFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-heading",
  display: "swap",
});
const codeFont = JetBrains_Mono({ subsets: ["latin"], variable: "--font-code", display: "swap" });
// The footer wordmark only (owner's pick from ten candidates): heavy, wide and distinctive, with
// one weight, so its letters have clean outlines to draw (a variable font's overlapping shapes
// show seams when stroked).
const wordmarkFont = Dela_Gothic_One({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-wordmark",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "DBTableSketch: design your database visually or in code",
    template: "%s | DBTableSketch",
  },
  description:
    "A self-hostable, open source database diagram tool: draw tables on a canvas or write DBML, and both stay in sync.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        bodyFont.variable,
        headingFont.variable,
        codeFont.variable,
        wordmarkFont.variable,
      )}
    >
      <head>
        {/* Sends deep app links from the 404 page to the app; see public/app-redirect.js. */}
        <script src={`${basePath}/app-redirect.js`} data-base-path={basePath} />
      </head>
      <body className="flex min-h-screen flex-col font-sans">
        <RootProvider
          search={{
            // Static export: the index is prebuilt by app/api/search/route.ts.
            options: { type: "static", api: `${basePath}/api/search` },
          }}
        >
          {children}
        </RootProvider>
      </body>
    </html>
  );
}
