import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCardSkeleton } from "@/components/auth/AuthParts";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export const metadata: Metadata = {
  title: "Reset password — Trava",
  robots: { index: false },
  referrer: "no-referrer",
};

interface ResetPasswordSearchParams {
  token?: string | string[];
}

interface ResetPasswordPageProps {
  searchParams: Promise<ResetPasswordSearchParams>;
}

async function ResetPasswordContent({ searchParams }: ResetPasswordPageProps) {
  const { token } = await searchParams;
  let tokenValue: string | undefined;
  if (typeof token === "string") {
    tokenValue = token;
  }
  return <ResetPasswordForm token={tokenValue} />;
}

export default function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  return (
    <Suspense fallback={<AuthCardSkeleton />}>
      <ResetPasswordContent searchParams={searchParams} />
    </Suspense>
  );
}
