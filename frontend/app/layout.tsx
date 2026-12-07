import type { Metadata, Viewport } from "next";
import { Betania_Patmos, Inter, Konkhmer_Sleokchher } from "next/font/google";
import {
  NavigationHistoryProvider,
  PageTransition,
  ToastProvider,
} from "@/components/ui";
import "./globals.css";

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
            <PageTransition scope="root" className="flex flex-1 flex-col">
              {children}
            </PageTransition>
          </NavigationHistoryProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
