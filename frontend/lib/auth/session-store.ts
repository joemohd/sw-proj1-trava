"use client";

import { useSyncExternalStore } from "react";
import type { UserProfile } from "@/lib/api";
import {
  invalidateSessionCache,
  readSessionCache,
  writeSessionCache,
} from "@/lib/session-cache";

const AUTH_USER_CACHE_KEY = "auth:user";

const authListeners = new Set<() => void>();
let cachedUserSnapshot: UserProfile | null = null;
let cachedUserLoaded = false;

function subscribeAuthCache(listener: () => void): () => void {
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

function getAuthClientSnapshot(): UserProfile | null {
  if (!cachedUserLoaded) {
    cachedUserLoaded = true;
    cachedUserSnapshot = readSessionCache<UserProfile>(AUTH_USER_CACHE_KEY);
  }
  return cachedUserSnapshot;
}

function getAuthServerSnapshot(): UserProfile | null {
  return null;
}

export function setAuthCacheSnapshot(user: UserProfile | null): void {
  cachedUserLoaded = true;
  cachedUserSnapshot = user;
  if (user) {
    writeSessionCache(AUTH_USER_CACHE_KEY, user);
  } else {
    invalidateSessionCache(AUTH_USER_CACHE_KEY);
  }
  for (const listener of authListeners) {
    listener();
  }
}

export function useCachedAuthUser(): UserProfile | null {
  return useSyncExternalStore(
    subscribeAuthCache,
    getAuthClientSnapshot,
    getAuthServerSnapshot,
  );
}
