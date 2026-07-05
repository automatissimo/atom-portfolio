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
  title: "Atom Portfolio",
  description:
    "Visualizza il tuo portafoglio finanziario come un modello atomico 3D: il nucleo è la strategia core, gli elettroni sono i satelliti che orbitano — orario per i guadagni, antiorario per le perdite.",
  keywords: ["portafoglio", "investimenti", "visualizzazione", "atomo", "finanza", "Excel"],
  openGraph: {
    title: "Atom Portfolio",
    description: "Il tuo portafoglio come modello atomico 3D interattivo.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="it"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
