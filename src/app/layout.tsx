import { Suspense } from "react";
import type { Metadata } from "next";
import localFont from "next/font/local";
import Headquarters from "@/components/headquarters";
import { appearanceScript } from "@/components/shell/appearance-script";
import { defaultPalette } from "@/components/shell/palettes";
import "./globals.css";

const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "scalableAnnotations operations",
  description:
    "Private operations workspace for the scalableAnnotations team: assignments, workflow runs, reviews, approvals and deliverables.",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-theme="dark"
      data-palette={defaultPalette}
      className={inter.variable}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceScript }} />
      </head>
      <body>
        {/* Here rather than in the page, so moving between screens keeps it. */}
        <Suspense>
          <Headquarters />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
