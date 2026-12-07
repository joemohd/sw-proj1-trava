"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, likePost, unlikePost } from "@/lib/api";
import { Button, CheckIcon, useToast } from "@/components/ui";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { loginWithNext, ROUTES } from "@/lib/routes";
import { expirePostCache } from "./expire-cache";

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

    const prevLiked = liked;
    const prevCount = likeCount;
    const nextLiked = !prevLiked;
    const optimisticCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));

    // Optimistic update (<50ms feedback per Doherty Threshold); revert on failure
    setLiked(nextLiked);
    setLikeCount(optimisticCount);
    setPending(true);

    try {
      const result = nextLiked
        ? await likePost(postId)
        : await unlikePost(postId);
      expirePostCache(postId);
      setLiked(result.liked);
      setLikeCount(result.likeCount);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setLiked(prevLiked);
          setLikeCount(prevCount);
          router.push(loginWithNext(postPath));
          return;
        }
        if (nextLiked && err.status === 409) {
          // BLG-06: already liked — keep liked without double-incrementing count
          setLiked(true);
          setLikeCount(prevCount);
          toast("You already liked this post");
          return;
        }
        if (!nextLiked && err.status === 404) {
          setLiked(false);
          setLikeCount(prevCount);
          return;
        }
        setLiked(prevLiked);
        setLikeCount(prevCount);
        toast(err.messages[0] ?? "Could not update like. Please try again.");
      } else {
        setLiked(prevLiked);
        setLikeCount(prevCount);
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
        onClick={handleToggle}
        className="journal-like-btn"
      >
        {liked && <CheckIcon size={14} />}
        {liked ? "Liked" : "Like"}
      </Button>
      <span className="journal-like-count" aria-live="polite" aria-atomic="true">
        {countText}
      </span>
    </div>
  );
}
