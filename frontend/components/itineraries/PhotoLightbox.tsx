"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Dialog } from "@/components/ui";

export interface LightboxImage {
  id: string;
  url: string;
  alt: string;
}

export interface PhotoLightboxController {
  activeIndex: number | null;
  openAt: (index: number, trigger?: HTMLElement | null) => void;
  close: () => void;
  setActiveIndex: (index: number) => void;
}

export function usePhotoLightbox(): PhotoLightboxController {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const openAt = useCallback((index: number, trigger?: HTMLElement | null) => {
    if (trigger) {
      triggerRef.current = trigger;
    } else if (document.activeElement instanceof HTMLElement) {
      triggerRef.current = document.activeElement;
    } else {
      triggerRef.current = null;
    }
    setActiveIndex(index);
  }, []);

  const close = useCallback(() => {
    setActiveIndex(null);
    const target = triggerRef.current;
    triggerRef.current = null;
    if (target && target.isConnected) {
      window.requestAnimationFrame(() => {
        if (target.isConnected) {
          target.focus();
        }
      });
    }
  }, []);

  return { activeIndex, openAt, close, setActiveIndex };
}

export interface PhotoLightboxProps {
  images: LightboxImage[];
  activeIndex: number | null;
  onClose: () => void;
  onSelectIndex: (index: number) => void;
  title: string;
}

export function PhotoLightbox({
  images,
  activeIndex,
  onClose,
  onSelectIndex,
  title,
}: PhotoLightboxProps) {
  const isOpen = activeIndex !== null && images.length > 0;

  let safeIndex = 0;
  if (activeIndex !== null && images.length > 0) {
    safeIndex = Math.min(Math.max(activeIndex, 0), images.length - 1);
  }

  const handlePrev = useCallback(() => {
    if (images.length <= 1) {
      return;
    }
    onSelectIndex((safeIndex - 1 + images.length) % images.length);
  }, [images.length, onSelectIndex, safeIndex]);

  const handleNext = useCallback(() => {
    if (images.length <= 1) {
      return;
    }
    onSelectIndex((safeIndex + 1) % images.length);
  }, [images.length, onSelectIndex, safeIndex]);

  useEffect(() => {
    if (!isOpen || images.length <= 1) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        handlePrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        handleNext();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, images.length, handlePrev, handleNext]);

  if (images.length === 0) {
    return null;
  }

  const currentImage = images[safeIndex];
  const counterLabel = `${safeIndex + 1} of ${images.length}`;

  const footerContent: ReactNode = (
    <div className="photo-lightbox-controls">
      <span className="photo-lightbox-counter" aria-live="polite" aria-atomic="true">
        {counterLabel}
      </span>
      {images.length > 1 && (
        <div className="photo-lightbox-nav">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handlePrev}
            aria-label="Previous photo"
          >
            Previous
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleNext}
            aria-label="Next photo"
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
      label={counterLabel}
      title={title}
      closeLabel="Close photo viewer"
      className="photo-lightbox-dialog"
      footer={footerContent}
    >
      {isOpen && currentImage && (
        <div className="photo-lightbox-stage">
          {/* eslint-disable-next-line @next/next/no-img-element -- external Cloudinary URLs are not allowlisted in next.config.ts */}
          <img
            src={currentImage.url}
            alt={currentImage.alt}
            className="photo-lightbox-img"
          />
        </div>
      )}
    </Dialog>
  );
}
