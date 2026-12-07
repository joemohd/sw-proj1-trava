import type { PostImage } from "@/lib/api/journal";

export interface PostGalleryProps {
  images: PostImage[];
  postTitle: string;
}

/**
 * Responsive photo gallery for up to 5 post images (BLG-10).
 * Uses plain `<img>` because Cloudinary URLs are served from an external host
 * not configured in `next.config.ts`.
 */
export function PostGallery({ images, postTitle }: PostGalleryProps) {
  if (images.length === 0) {
    return null;
  }

  return (
    <section className="journal-gallery" aria-label="Post photographs">
      <div className="journal-gallery-grid" data-count={String(images.length)}>
        {images.map((image, index) => (
          <figure key={image.id} className="journal-gallery-figure">
            {/* eslint-disable-next-line @next/next/no-img-element -- external Cloudinary URLs are not allowlisted in next.config.ts */}
            <img
              src={image.url}
              alt={`Photograph ${index + 1} of ${images.length} from ${postTitle}`}
              loading={index === 0 ? "eager" : "lazy"}
              className="journal-gallery-img"
            />
          </figure>
        ))}
      </div>
    </section>
  );
}
