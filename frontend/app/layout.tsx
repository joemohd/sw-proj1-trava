// Load the global cascade before UI components can introduce their own layers.
import "./globals.css";
import { MainContentTransition } from "@/components/ui/PageTransition";
import type { Metadata, Viewport } from "next";
import { Betania_Patmos, Inter, Konkhmer_Sleokchher } from "next/font/google";
import {
  NavigationHistoryProvider,
  ToastProvider,
} from "@/components/ui";

const konkhmer = Konkhmer_Sleokchher({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-konkhmer",
});

const betania = Betania_Patmos({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  adjustFontFallback: false,
  variable: "--font-betania",
});

const inter = Inter({
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Trava",
  description: "Travel Planning and Booking Platform",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${konkhmer.variable} ${betania.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ToastProvider>
          <NavigationHistoryProvider>
            <MainContentTransition />
            {children}
          </NavigationHistoryProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
