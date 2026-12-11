"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink, LinkButton, useToast } from "@/components/ui";
import { FavouriteButton } from "@/components/favourites/FavouriteButton";
import { ShareLinkButton } from "@/components/journal/ShareLinkButton";
import { ApiError, cloneItinerary } from "@/lib/api";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { loginWithNext, ROUTES } from "@/lib/routes";
import { describeApiError } from "../itinerary-helpers";
import { ReportItineraryDialog } from "./ReportItineraryDialog";

export interface PublicItineraryActionsProps {
  itineraryId: string;
  authorId: string;
  title?: string;
}

export function PublicItineraryActions({
  itineraryId,
  authorId,
  title,
}: PublicItineraryActionsProps) {
  const router = useRouter();
  const { toast } = useToast();
  const user = useCachedAuthUser();
  const [cloning, setCloning] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const currentPath = ROUTES.itinerary(itineraryId);

  if (user && user.id === authorId) {
    return (
      <div className="itn-actions">
        <FavouriteButton itemType="itinerary" itemId={itineraryId} />
        <ButtonLink href={ROUTES.editItinerary(itineraryId)} variant="primary" size="sm">
          Edit itinerary
        </ButtonLink>
        <ButtonLink href={ROUTES.myItinerary(itineraryId)} variant="secondary" size="sm">
          Open my dossier
        </ButtonLink>
        <Button variant="ghost" size="sm" onClick={() => window.print()}>
          Print
        </Button>
        <ShareLinkButton path={currentPath} title={title} />
      </div>
    );
  }

  if (user && user.role !== "user") {
    return (
      <div className="itn-actions">
        <Button variant="ghost" size="sm" onClick={() => window.print()}>
          Print
        </Button>
        <ShareLinkButton path={currentPath} title={title} />
      </div>
    );
  }

  const handleClone = async () => {
    if (!user) {
      router.push(loginWithNext(currentPath));
      return;
    }
    if (cloning) {
      return;
    }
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

  let cloneStatus: "pending" | "idle";
  if (cloning) {
    cloneStatus = "pending";
  } else {
    cloneStatus = "idle";
  }

  let cloneLabel: string;
  if (user) {
    cloneLabel = "Clone to my itineraries";
  } else {
    cloneLabel = "Sign in to clone";
  }

  return (
    <div className="itn-actions">
      <FavouriteButton itemType="itinerary" itemId={itineraryId} />
      <Button
        variant="primary"
        size="sm"
        onClick={handleClone}
        disabled={cloning}
        status={cloneStatus}
        pendingLabel="Cloning…"
      >
        {cloneLabel}
      </Button>
      <Button variant="ghost" size="sm" onClick={() => window.print()}>
        Print
      </Button>
      <ShareLinkButton path={currentPath} title={title} />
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
