import type { PostImage } from "@/lib/api";

export interface PostGalleryProps {
  images: PostImage[];
  postTitle: string;
}

export function PostGallery({ images, postTitle }: PostGalleryProps) {
  if (images.length === 0) {
    return null;
  }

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
          return (
            <figure key={image.id} className="journal-gallery-figure">
              {/* eslint-disable-next-line @next/next/no-img-element -- external Cloudinary URLs are not allowlisted in next.config.ts */}
              <img
                src={image.url}
                alt={`Photograph ${index + 1} of ${images.length} from ${postTitle}`}
                loading={loadingMode}
                className="journal-gallery-img"
              />
            </figure>
          );
        })}
      </div>
    </section>
  );
}
