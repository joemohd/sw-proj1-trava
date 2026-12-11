"use client";

import type { PostImage } from "@/lib/api";
import {
  PhotoLightbox,
  usePhotoLightbox,
  type LightboxImage,
} from "@/components/itineraries/PhotoLightbox";

export interface PostGalleryProps {
  images: PostImage[];
  postTitle: string;
}

export function PostGallery({ images, postTitle }: PostGalleryProps) {
  const lightbox = usePhotoLightbox();

  if (images.length === 0) {
    return null;
  }

  const lightboxImages: LightboxImage[] = images.map((image, index) => ({
    id: image.id,
    url: image.url,
    alt: `Photograph ${index + 1} of ${images.length} from ${postTitle}`,
  }));

  return (
    <section className="journal-gallery" aria-label="Post photographs">
      <div className="journal-gallery-grid" data-count={String(images.length)}>
        {images.map((image, index) => {
          let loadingMode: "eager" | "lazy";
          if (index === 0) {
            loadingMode = "eager";
          } else {
            loadingMode = "lazy";
          }
          const altText = `Photograph ${index + 1} of ${images.length} from ${postTitle}`;
          return (
            <figure key={image.id} className="journal-gallery-figure">
              <button
                type="button"
                className="journal-gallery-btn"
                onClick={(event) => lightbox.openAt(index, event.currentTarget)}
                aria-label={`View ${altText.toLowerCase()} full size`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- external Cloudinary URLs are not allowlisted in next.config.ts */}
                <img
                  src={image.url}
                  alt={altText}
                  loading={loadingMode}
                  className="journal-gallery-img"
                />
              </button>
            </figure>
          );
        })}
      </div>

      <PhotoLightbox
        images={lightboxImages}
        activeIndex={lightbox.activeIndex}
        onClose={lightbox.close}
        onSelectIndex={lightbox.setActiveIndex}
        title={postTitle}
      />
    </section>
  );
}
