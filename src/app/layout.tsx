import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Martian_Mono } from "next/font/google";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  axes: ["opsz", "wdth"],
});

const martian = Martian_Mono({
  variable: "--font-martian",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Jiro — les délestages d’Antananarivo, en direct",
    template: "%s — Jiro",
  },
  description:
    "Jiro suit les coupures de courant d’Antananarivo quartier par quartier, en temps réel, à partir des signalements des habitants.",
};

export const viewport: Viewport = {
  themeColor: "#f3eee4",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${bricolage.variable} ${martian.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
