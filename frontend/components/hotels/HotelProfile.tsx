import type { ReactNode } from "react";
import { HotelIcon } from "@/components/ui";
import type { HotelDetails } from "@/lib/api";
import { formatRating, StarClass } from "./HotelResultCard";

export interface HotelProfileProps {
  hotel: HotelDetails;
  city: string | null;
  country: string | null;
  reviewCount: number;
  /** Rendered beside the description and amenities (the policies panel). */
  aside?: ReactNode;
}

const MAX_PHOTOS = 5;

/** Up to five photos: one lead image plus a quiet grid (HTL-02). */
function HotelGallery({ name, imageUrls }: { name: string; imageUrls: string[] }) {
  const photos = imageUrls.slice(0, MAX_PHOTOS);
  if (photos.length === 0) {
    return (
      <div className="hotel-gallery hotel-gallery-empty" aria-hidden="true">
        <HotelIcon size={32} />
      </div>
    );
  }
  return (
    <div className={`hotel-gallery hotel-gallery-${photos.length}`}>
      {photos.map((url, index) => (
        <figure key={url} className="hotel-gallery-item">
          {/* eslint-disable-next-line @next/next/no-img-element -- hotel photos are hosted by the backend/Cloudinary outside next/image remotePatterns */}
          <img
            src={url}
            alt={index === 0 ? `${name}` : `${name}, photo ${index + 1}`}
            loading={index === 0 ? "eager" : "lazy"}
            decoding="async"
          />
        </figure>
      ))}
    </div>
  );
}

/**
 * Hotel profile (HTL-02): name, star class, address, rating with review
 * count, description and amenities.
 */
export function HotelProfile({ hotel, city, country, reviewCount, aside }: HotelProfileProps) {
  const location = [hotel.address, city, country].filter(Boolean).join(", ");
  const rating = reviewCount > 0 ? formatRating(hotel.averageRating) : null;

  return (
    <section className="hotel-profile" aria-labelledby="hotel-name">
      <div className="hotel-profile-head">
        <StarClass stars={hotel.starClass} />
        <h1 id="hotel-name" className="hotel-profile-name">
          {hotel.name}
        </h1>
        <p className="hotel-profile-location">{location}</p>
        <p className="hotel-profile-rating">
          {rating ? (
            <>
              <span className="hotel-rating-score">{rating}</span>
              <span className="hotel-rating-scale">
                {" "}
                / 5{reviewCount > 0 && ` · ${reviewCount} ${reviewCount === 1 ? "review" : "reviews"}`}
              </span>
            </>
          ) : (
            <span className="hotel-rating-scale">Not yet rated</span>
          )}
        </p>
      </div>

      <HotelGallery name={hotel.name} imageUrls={hotel.imageUrls} />

      <div className="hotel-overview">
        <div className="hotel-profile-body">
          {hotel.description && <p className="hotel-profile-description">{hotel.description}</p>}
          {hotel.amenities.length > 0 && (
            <div className="hotel-amenities">
              <h2 className="hotel-section-label">Amenities</h2>
              <ul className="hotel-amenity-list">
                {hotel.amenities.map((amenity) => (
                  <li key={amenity}>{amenity}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
        {aside}
      </div>
    </section>
  );
}
