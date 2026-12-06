import Image from "next/image";
import type { ReactNode } from "react";
import "@/styles/auth.css";
import { AuthTopbar } from "@/components/auth/AuthParts";
import { PageTransition } from "@/components/ui/PageTransition";
import eaglesSky from "@/public/images/login/eagles-sky.jpeg";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-shell">
      <a href="#auth-main" className="skip-link">
        Skip to main content
      </a>

      <div className="auth-sky-backdrop" aria-hidden="true">
        <Image
          src={eaglesSky}
          alt=""
          fill
          priority
          fetchPriority="high"
          sizes="100vw"
          className="auth-sky-image"
        />
      </div>

      <AuthTopbar />

      <div className="auth-layout">
        <main id="auth-main" className="auth-panel">
          <PageTransition scope="panel" className="auth-panel-inner">
            {children}
          </PageTransition>
        </main>

        <div className="auth-visual-spacer" aria-hidden="true" />
      </div>
    </div>
  );
}
