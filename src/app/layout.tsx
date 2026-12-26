import type { Metadata, Viewport } from "next";
import { Noto_Sans_TC } from "next/font/google";
import { AuthProvider } from "@/lib/auth-context";
import "./globals.css";

const notoSansTc = Noto_Sans_TC({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

function resolveMetadataBase(): URL {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) {
    try {
      return new URL(explicit);
    } catch {
      // ignore invalid URL
    }
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    return new URL(vercelUrl.startsWith("http") ? vercelUrl : `https://${vercelUrl}`);
  }
  return new URL("http://localhost:3000");
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: "Wallplus — 互動教學協作牆",
  description:
    "支援 PPT 式逐步呈現區段控制、截圖即時出題、彈幕文字雲、15 種多媒體全班共創與「下課」全融合 AI Takeaway 摘要的新世代互動課堂牆。",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/wallplus-icon.png", type: "image/png", sizes: "256x256" },
    ],
    shortcut: "/favicon.ico",
    apple: "/wallplus-icon.png",
  },
  openGraph: {
    title: "Wallplus — 互動教學協作牆",
    description:
      "支援 PPT 式逐步呈現區段控制、截圖即時出題、彈幕文字雲與「下課」全融合 AI Takeaway 摘要的互動課堂牆。",
    type: "website",
    locale: "zh_TW",
    siteName: "Wallplus",
    images: [{ url: "/wallplus-icon.png", width: 256, height: 256, alt: "Wallplus" }],
  },
  twitter: {
    card: "summary",
    title: "Wallplus — 互動教學協作牆",
    description:
      "支援 PPT 式逐步呈現區段控制、備課題庫 8 大互動題型與 AI Takeaway 摘要。",
    images: ["/wallplus-icon.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FFFDF9",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant" className={notoSansTc.className}>
      <body className="min-h-[100dvh] bg-[#FFFDF9] text-slate-900 antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
