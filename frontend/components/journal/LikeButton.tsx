"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError } from "@/lib/api";
import { likePost, unlikePost } from "@/lib/api/journal";
import { Button, useToast } from "@/components/ui";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { loginWithNext, ROUTES } from "@/lib/routes";

export interface LikeButtonProps {
  postId: string;
  initialLikeCount: number;
}

/**
 * Client-side Like / Unlike control for published posts (BLG-06, ACC-10).
 * Starts unliked (the public post endpoint does not return viewer-specific like state)
 * and synchronises cleanly on 409 (already liked) or 404 (not liked).
 */
export function LikeButton({ postId, initialLikeCount }: LikeButtonProps) {
  const router = useRouter();
  const user = useCachedAuthUser();
  const { toast } = useToast();

  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(initialLikeCount);
  const [pending, setPending] = useState(false);

  const postPath = ROUTES.journalPost(postId);

  const handleToggle = async () => {
    if (pending) return;

    // ACC-10: guests must sign in before liking a post
    if (!user) {
      router.push(loginWithNext(postPath));
      return;
    }

    setPending(true);
    try {
      if (!liked) {
        const result = await likePost(postId);
        setLiked(result.liked);
        setLikeCount(result.likeCount);
      } else {
        const result = await unlikePost(postId);
        setLiked(result.liked);
        setLikeCount(result.likeCount);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          router.push(loginWithNext(postPath));
          return;
        }
        if (!liked && err.status === 409) {
          // BLG-06: already liked — sync UI state without unliking
          setLiked(true);
          toast("You already liked this post");
          return;
        }
        if (liked && err.status === 404) {
          setLiked(false);
          return;
        }
        toast(err.messages[0] ?? "Could not update like. Please try again.");
      } else {
        toast("Could not update like. Please try again.");
      }
    } finally {
      setPending(false);
    }
  };

  const countText = likeCount === 1 ? "1 like" : `${likeCount} likes`;

  return (
    <div className="journal-like-group">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-pressed={liked}
        disabled={pending}
        status={pending ? "pending" : "idle"}
        pendingLabel={liked ? "Removing…" : "Saving…"}
        onClick={handleToggle}
        className="journal-like-btn"
      >
        {liked ? "Liked" : "Like"}
      </Button>
      <span className="journal-like-count" aria-live="polite" aria-atomic="true">
        {countText}
      </span>
    </div>
  );
}
