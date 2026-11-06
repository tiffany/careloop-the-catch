import type { Metadata } from "next";
import { Bricolage_Grotesque, Newsreader } from "next/font/google";
import "./globals.css";

const sans = Bricolage_Grotesque({ variable: "--font-sans-ui", subsets: ["latin"] });
const serif = Newsreader({ variable: "--font-serif-doc", subsets: ["latin"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "CareLoop — The Catch",
  description: "Find what's quietly falling through the cracks across a week of care paperwork.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
