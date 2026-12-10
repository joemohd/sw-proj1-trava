"use client";

import { Suspense } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import { SkeletonLine } from "@/components/ui";
import { FlightCheckout } from "./FlightCheckout";

interface FlightCheckoutScreenProps {
  bookingId: string;
  initialPaymentId: string;
  loginNextPath: string;
}

export function FlightCheckoutScreen(props: FlightCheckoutScreenProps) {
  return (
    <AuthenticatedShell
      allowedRoles={["user"]}
      mainLabel="Flight checkout"
      loginNextPath={props.loginNextPath}
    >
      {() => (
        <Suspense fallback={<SkeletonLine variant="title" />}>
          <FlightCheckout
            bookingId={props.bookingId}
            initialPaymentId={props.initialPaymentId}
            key={props.bookingId}
          />
        </Suspense>
      )}
    </AuthenticatedShell>
  );
}
