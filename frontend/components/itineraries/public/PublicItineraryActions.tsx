"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink, LinkButton, useToast } from "@/components/ui";
import { ApiError, cloneItinerary } from "@/lib/api";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { loginWithNext, ROUTES } from "@/lib/routes";
import { describeApiError } from "../itinerary-helpers";
import { ReportItineraryDialog } from "./ReportItineraryDialog";

export interface PublicItineraryActionsProps {
  itineraryId: string;
  authorId: string;
}

/**
 * ITN-21, GEN-09, ACC-10: clone and report for travelers; guests are sent to
 * log in and brought back. The author sees links to their own planner instead.
 * Moderators and administrators cannot clone or report (backend: travelers only).
 */
export function PublicItineraryActions({ itineraryId, authorId }: PublicItineraryActionsProps) {
  const router = useRouter();
  const { toast } = useToast();
  const user = useCachedAuthUser();
  const [cloning, setCloning] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const currentPath = ROUTES.itinerary(itineraryId);

  if (user && user.id === authorId) {
    return (
      <div className="itn-actions">
        <ButtonLink href={ROUTES.editItinerary(itineraryId)} variant="primary" size="sm">
          Edit itinerary
        </ButtonLink>
        <ButtonLink href={ROUTES.myItinerary(itineraryId)} variant="secondary" size="sm">
          Open my dossier
        </ButtonLink>
      </div>
    );
  }

  if (user && user.role !== "user") {
    return null;
  }

  const handleClone = async () => {
    if (!user) {
      router.push(loginWithNext(currentPath));
      return;
    }
    if (cloning) return;
    setCloning(true);
    try {
      const copy = await cloneItinerary(itineraryId);
      toast("Itinerary cloned. Your copy is private until you publish it.");
      router.push(ROUTES.editItinerary(copy.id));
    } catch (err) {
      setCloning(false);
      if (err instanceof ApiError && err.status === 401) {
        router.push(loginWithNext(currentPath));
        return;
      }
      toast(describeApiError(err, "The itinerary could not be cloned. Try again."));
    }
  };

  const handleReport = () => {
    if (!user) {
      router.push(loginWithNext(currentPath));
      return;
    }
    setReportOpen(true);
  };

  return (
    <div className="itn-actions">
      <Button
        variant="primary"
        size="sm"
        onClick={handleClone}
        disabled={cloning}
        status={cloning ? "pending" : "idle"}
        pendingLabel="Cloning…"
      >
        {user ? "Clone to my itineraries" : "Sign in to clone"}
      </Button>
      <LinkButton tone="quiet" onClick={handleReport}>
        Report itinerary
      </LinkButton>
      {user && (
        <ReportItineraryDialog
          open={reportOpen}
          onOpenChange={setReportOpen}
          itineraryId={itineraryId}
          currentPath={currentPath}
        />
      )}
    </div>
  );
}
