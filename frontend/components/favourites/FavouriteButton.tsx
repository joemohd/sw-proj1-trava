"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, HeartIcon, useToast } from "@/components/ui";
import {
  addFavourite,
  ApiError,
  checkFavourite,
  removeFavourite,
  type FavouriteItemType,
} from "@/lib/api";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { loginWithNext } from "@/lib/routes";

export interface FavouriteButtonProps {
  itemType: FavouriteItemType;
  itemId: string;
  className?: string;
}

export function FavouriteButton({ itemType, itemId, className }: FavouriteButtonProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const user = useCachedAuthUser();
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  const isRegisteredUser = user?.role === "user";

  useEffect(() => {
    if (!isRegisteredUser) {
      return;
    }
    const controller = new AbortController();
    checkFavourite(itemType, itemId, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setSaved(res.isFavourite);
        }
      })
      .catch(() => {
        // Ignore initial check errors silently
      });
    return () => controller.abort();
  }, [isRegisteredUser, itemType, itemId]);

  const effectiveSaved = isRegisteredUser && saved;

  if (user && user.role !== "user") {
    return null;
  }

  const currentPath = () => {
    const base = pathname || "/";
    if (typeof window !== "undefined" && window.location.search) {
      return `${base}${window.location.search}`;
    }
    return base;
  };

  const handleToggle = async () => {
    if (!user) {
      router.push(loginWithNext(currentPath()));
      return;
    }
    if (pending) {
      return;
    }
    const previous = saved;
    setSaved(!previous);
    setPending(true);
    try {
      if (previous) {
        await removeFavourite(itemType, itemId);
        toast("Removed from favourites");
      } else {
        await addFavourite(itemType, itemId);
        toast("Saved to favourites");
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSaved(previous);
        router.push(loginWithNext(currentPath()));
        return;
      }
      if (error instanceof ApiError && error.status === 409 && !previous) {
        setSaved(true);
        return;
      }
      setSaved(previous);
      toast("Could not update favourites. Please try again.");
    } finally {
      setPending(false);
    }
  };

  let label = "Save";
  if (effectiveSaved) {
    label = "Saved";
  }

  let ariaLabel = `Save ${itemType} to favourites`;
  if (effectiveSaved) {
    ariaLabel = `Remove ${itemType} from favourites`;
  }

  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      className={className}
      aria-pressed={effectiveSaved}
      aria-label={ariaLabel}
      disabled={pending}
      onClick={handleToggle}
    >
      <HeartIcon size={15} filled={effectiveSaved} />
      <span>{label}</span>
    </Button>
  );
}
