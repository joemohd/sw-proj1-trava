import type { ReactNode } from "react";
import { HotelIcon } from "@/components/ui";
import type { HotelDetails } from "@/lib/api";
import { formatRating, StarClass } from "./HotelResultCard";

export interface HotelProfileProps {
  hotel: HotelDetails;
  city: string | null;
  country: string | null;
  reviewCount: number;
  aside?: ReactNode;
}

const MAX_PHOTOS = 5;

interface HotelGalleryProps {
  name: string;
  imageUrls: string[];
}

function HotelGallery({ name, imageUrls }: HotelGalleryProps) {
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
      {photos.map((url, index) => {
        let altText = `${name}, photo ${index + 1}`;
        let loadingMode: "eager" | "lazy" = "lazy";
        if (index === 0) {
          altText = `${name}`;
          loadingMode = "eager";
        }
        return (
          <figure key={url} className="hotel-gallery-item">
            {/* eslint-disable-next-line @next/next/no-img-element -- hotel photos are hosted by the backend/Cloudinary outside next/image remotePatterns */}
            <img
              src={url}
              alt={altText}
              loading={loadingMode}
              decoding="async"
            />
          </figure>
        );
      })}
    </div>
  );
}

export function HotelProfile({ hotel, city, country, reviewCount, aside }: HotelProfileProps) {
  const location = [hotel.address, city, country].filter(Boolean).join(", ");
  let rating: string | null = null;
  if (reviewCount > 0) {
    rating = formatRating(hotel.averageRating);
  }
  let reviewWord = "reviews";
  if (reviewCount === 1) {
    reviewWord = "review";
  }
  let ratingContent: ReactNode = <span className="hotel-rating-scale">Not yet rated</span>;
  if (rating) {
    ratingContent = (
      <>
        <span className="hotel-rating-score">{rating}</span>
        <span className="hotel-rating-scale">
          {" "}
          / 5{reviewCount > 0 && ` · ${reviewCount} ${reviewWord}`}
        </span>
      </>
    );
  }

  return (
    <section className="hotel-profile" aria-labelledby="hotel-name">
      <div className="hotel-profile-head">
        <StarClass stars={hotel.starClass} />
        <h1 id="hotel-name" className="hotel-profile-name">
          {hotel.name}
        </h1>
        <p className="hotel-profile-location">{location}</p>
        <p className="hotel-profile-rating">{ratingContent}</p>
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
