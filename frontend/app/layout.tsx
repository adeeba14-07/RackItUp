import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CrackSight — See the unseen. Secure the structure.",
  description:
    "AI crack detection for structural inspection. See the unseen. Secure the structure.",
  icons: {
    icon: [{ url: "/logo-icon.png", type: "image/png", sizes: "1024x1024" }],
    shortcut: ["/logo-icon.png"],
    apple: [{ url: "/logo-icon.png", sizes: "1024x1024" }],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
