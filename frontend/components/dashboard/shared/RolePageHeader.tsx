"use client";

import "@/styles/role-workspace.css";
import type { ReactNode } from "react";
import { Heading } from "@/components/ui";

export interface RolePageHeaderProps {
  kicker: string;
  title: string;
  subtitle?: string;
  logoUrl?: string;
  logoAlt?: string;
  statusBadge?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  banner?: ReactNode;
}

/**
 * Shared editorial page masthead for Administrator, Airline Moderator,
 * and Hotel Moderator dashboards and management pages.
 */
export function RolePageHeader({
  kicker,
  title,
  subtitle,
  logoUrl,
  logoAlt,
  statusBadge,
  meta,
  actions,
  banner,
}: RolePageHeaderProps) {
  return (
    <section className="role-masthead">
      <div className="app-container">
        <div className="role-masthead-row">
          <div className="role-masthead-identity">
            <span className="role-masthead-kicker">{kicker}</span>
            <div className="role-masthead-title-row">
              {logoUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={logoUrl}
                  alt={logoAlt ?? title}
                  width={44}
                  height={44}
                  className="role-masthead-logo"
                />
              )}
              <Heading as="h1" className="role-masthead-title">
                {title}
              </Heading>
              {statusBadge}
            </div>
            {subtitle && <p className="role-masthead-subtitle">{subtitle}</p>}
            {meta && <div className="role-masthead-meta">{meta}</div>}
          </div>

          {actions && <div className="role-masthead-actions">{actions}</div>}
        </div>

        {banner}
      </div>
    </section>
  );
}
