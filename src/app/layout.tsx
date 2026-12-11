import React from "react";
import Script from "next/script";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import CryptoDiscountBanner from "@/components/CryptoDiscountBanner";
import WholesaleAnnouncementBar from "@/components/WholesaleAnnouncementBar";
import MobileWholesalePill from "@/components/MobileWholesalePill";
import Footer from "@/components/Footer";
import LoadingProgress from "@/components/LoadingProgress";
import ConsentModal from "@/components/ConsentModal";
import Providers from "@/components/Providers";
import SmartsuppWidget from "@/components/SmartsuppWidget";
import BackToTopButton from "@/components/BackToTopButton";
import LivePulse from "@/components/LivePulse";
import ScrollToTop from "@/components/ScrollToTop";
import GoogleAnalytics from "@/components/GoogleAnalytics";
import { SITE_URL, OG_IMAGE } from "@/lib/site";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "BioLongevity Labs | Research Grade Peptides & Scientific Bioregulators",
    template: "%s | BioLongevity Labs"
  },
  description: "USA-made, lab-tested research grade peptides. Buy BPC-157, TB-500, and advanced bioregulators for scientific investigation. 99%+ purity guaranteed with third-party testing.",
  keywords: ["Research Grade Peptides", "Buy BPC-157", "TB-500 Research", "Peptide Synthesis USA", "Bioregulator Peptides", "Scientific Research Compounds"],
  authors: [{ name: "BioLongevity Labs" }],
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_URL,
    siteName: "BioLongevity Labs",
    title: "BioLongevity Labs | Premium Research Peptides & Bioregulators",
    description: "Highest purity BPC-157, TB-500, and advanced research compounds. 99%+ purity, US-manufactured, and lab-tested for scientific excellence.",
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    site: "@biolongevity",
    creator: "@biolongevity",
    title: "BioLongevity Labs | Premium Research Peptides",
    description: "Empowering breakthrough research with highest purity peptides and bioregulators.",
    images: [OG_IMAGE.url],
  },
  robots: {
    index: true,
    follow: true,
  },
};

import BottomNav from "@/components/BottomNav";
import CartDrawer from "@/components/CartDrawer";
import MaintenanceGuard from "@/components/MaintenanceGuard";
// KeepAlive removed as it's no longer needed for Vercel

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${inter.variable} font-sans antialiased min-h-screen flex flex-col bg-white text-slate-900 transition-colors duration-300`}
      >
        <script
          dangerouslySetInnerHTML={{
            __html: "if('scrollRestoration' in history)history.scrollRestoration='manual';if(!location.hash){scrollTo(0,0);}",
          }}
        />
        <ScrollToTop />
        <Providers>
          <MaintenanceGuard>
            <React.Suspense fallback={null}>
              <LoadingProgress />
            </React.Suspense>
            <ConsentModal />
            <WholesaleAnnouncementBar />
            <Navbar />
            <CryptoDiscountBanner />
            <main className="grow pb-24 md:pb-0">
              {children}
            </main>
            <MobileWholesalePill />
            <BottomNav />
            <CartDrawer />
            <LivePulse />
            <Footer />
          </MaintenanceGuard>
        </Providers>

        <SmartsuppWidget />
        <BackToTopButton />
        <GoogleAnalytics />

        {/* Global JSON-LD Schema */}
        <Script
          id="organization-schema"
          type="application/ld+json"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Organization",
              "name": "BioLongevity Labs",
              "url": SITE_URL,
              "logo": `${SITE_URL}/logo.png`,
              "sameAs": [
                "https://twitter.com/biolongevitylabs",
                "https://facebook.com/biolongevitylabs"
              ]
            })
          }}
        />

        <Script
          id="website-schema"
          type="application/ld+json"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              "name": "BioLongevity Labs",
              "url": SITE_URL,
              "potentialAction": {
                "@type": "SearchAction",
                "target": `${SITE_URL}/shop?search={search_term_string}`,
                "query-input": "required name=search_term_string"
              }
            })
          }}
        />
      </body>
    </html>
  );
}
