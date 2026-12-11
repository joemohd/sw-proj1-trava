import Image from "next/image";
import { Suspense, type ReactNode } from "react";
import "@/styles/auth.css";
import { AuthTopbar } from "@/components/auth/AuthParts";
import { MAIN_CONTENT_ID, SkipToMain } from "@/components/layout/SkipToMain";
import { PageTransition } from "@/components/ui";
import aeroplane from "@/public/images/login/aeroplane.jpeg";

interface AuthLayoutProps {
  children: ReactNode;
}

export default function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="auth-shell">
      <SkipToMain />

      <div className="auth-sky-backdrop" aria-hidden="true">
        <Image src={aeroplane} alt="" fill priority fetchPriority="high" sizes="100vw" className="auth-sky-image" />
      </div>

      <Suspense><AuthTopbar /></Suspense>

      <div className="auth-layout">
        <main id={MAIN_CONTENT_ID} tabIndex={-1} className="auth-panel">
          <PageTransition scope="panel" className="auth-panel-inner">
            {children}
          </PageTransition>
        </main>

        <aside className="auth-visual-spacer" aria-label="About Trava">
          <div className="auth-visual-folio">
            <span>Trava</span>
            <span>Travel &amp; Bookings</span>
          </div>

          <div className="auth-visual-body">
            <p className="auth-visual-kicker">the art of</p>
            <p className="auth-visual-headline">unhurried travel</p>
            <p className="auth-visual-deck">Search flights, reserve hotel rooms, and keep every trip budget in one calm place.</p>

            <p className="auth-visual-colophon">
              <span>Flights</span>
              <span aria-hidden="true">·</span>
              <span>Independent stays</span>
              <span aria-hidden="true">·</span>
              <span>Itineraries</span>
              <span aria-hidden="true">·</span>
              <span>Journal</span>
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
