"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, getPost, likePost, unlikePost } from "@/lib/api";
import { Button, HeartIcon, useToast } from "@/components/ui";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { loginWithNext, ROUTES } from "@/lib/routes";
import { expirePostCache } from "./expire-cache";

export interface LikeButtonProps {
  postId: string;
  initialLikeCount: number;
  initialLiked?: boolean;
}

export function LikeButton({
  postId,
  initialLikeCount,
  initialLiked = false,
}: LikeButtonProps) {
  const router = useRouter();
  const user = useCachedAuthUser();
  const { toast } = useToast();

  const [liked, setLiked] = useState(initialLiked);
  const [likeCount, setLikeCount] = useState(initialLikeCount);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!user || user.role !== "user") {
      return;
    }
    const controller = new AbortController();
    getPost(postId, 1, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setLiked(Boolean(res.liked));
          setLikeCount(res.likeCount);
        }
      })
      .catch(() => {
        // Ignore background sync errors
      });
    return () => controller.abort();
  }, [postId, user]);

  const postPath = ROUTES.journalPost(postId);

  const handleToggle = async () => {
    if (pending) {
      return;
    }

    if (!user) {
      router.push(loginWithNext(postPath));
      return;
    }

    if (user.role !== "user") {
      return;
    }

    const prevLiked = liked;
    const prevCount = likeCount;
    const nextLiked = !prevLiked;
    let delta: number;
    if (nextLiked) {
      delta = 1;
    } else {
      delta = -1;
    }
    const optimisticCount = Math.max(0, prevCount + delta);

    setLiked(nextLiked);
    setLikeCount(optimisticCount);
    setPending(true);

    try {
      let result: Awaited<ReturnType<typeof likePost>>;
      if (nextLiked) {
        result = await likePost(postId);
      } else {
        result = await unlikePost(postId);
      }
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

  let countText: string;
  if (likeCount === 1) {
    countText = "1 like";
  } else {
    countText = `${likeCount} likes`;
  }

  let buttonLabel: string;
  if (liked) {
    buttonLabel = "Liked";
  } else {
    buttonLabel = "Like";
  }

  if (user && user.role !== "user") {
    return (
      <div className="journal-like-group">
        <span className="journal-like-count">{countText}</span>
      </div>
    );
  }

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
        <HeartIcon size={15} filled={liked} />
        {buttonLabel}
      </Button>
      <span className="journal-like-count" aria-live="polite" aria-atomic="true">
        {countText}
      </span>
    </div>
  );
}
