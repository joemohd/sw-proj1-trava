import type { ReactNode } from "react";
import { Card, CardStretchedLink, HotelIcon, StarRating } from "@/components/ui";
import type { HotelSearchItem } from "@/lib/api";
import { formatCents } from "@/lib/format";
import { ROUTES, type HotelStayQuery } from "@/lib/routes";

export interface HotelResultCardProps {
  hotel: HotelSearchItem;
  stay: HotelStayQuery;
  headingLevel?: "h2" | "h3";
}

export interface StarClassProps {
  stars: number;
}

export function StarClass({ stars }: StarClassProps) {
  const count = Math.max(0, Math.min(5, Math.round(stars)));
  return <StarRating value={count} label={`${count}-star hotel`} className="hotel-stars" />;
}

export function formatRating(rating: number): string | null {
  if (rating > 0) {
    return rating.toFixed(1);
  }
  return null;
}

export function HotelResultCard({
  hotel,
  stay,
  headingLevel: Heading = "h2",
}: HotelResultCardProps) {
  const cover = hotel.imageUrls[0];
  const place = [hotel.city, hotel.country].filter(Boolean).join(", ");
  const rating = formatRating(hotel.averageRating);
  let nightWord = "nights";
  if (hotel.nights === 1) {
    nightWord = "night";
  }
  const nightsLabel = `${hotel.nights} ${nightWord}`;
  let roomWord = "rooms";
  if (hotel.freeRoomsCount === 1) {
    roomWord = "room";
  }
  const roomsLabel = `${hotel.freeRoomsCount} ${roomWord} free`;

  let mediaContent: ReactNode;
  if (cover) {
    mediaContent = (
      // eslint-disable-next-line @next/next/no-img-element -- hotel photos are hosted by the backend/Cloudinary outside next/image remotePatterns
      <img src={cover} alt="" loading="lazy" decoding="async" />
    );
  } else {
    mediaContent = (
      <div className="hotel-result-placeholder" aria-hidden="true">
        <HotelIcon size={28} />
      </div>
    );
  }

  let ratingContent: ReactNode = <span className="hotel-rating-scale">Not yet rated</span>;
  if (rating) {
    ratingContent = (
      <>
        <span className="hotel-rating-score">{rating}</span>
        <span className="hotel-rating-scale"> / 5 guest rating</span>
      </>
    );
  }

  return (
    <Card as="article" interactive className="search-result-card hotel-result">
      <div className="hotel-result-media">{mediaContent}</div>

      <div className="hotel-result-body">
        <div className="hotel-result-heading">
          <StarClass stars={hotel.starClass} />
          <Heading className="hotel-result-name">
            <CardStretchedLink href={ROUTES.hotel(hotel.id, stay)}>
              {hotel.name}
            </CardStretchedLink>
          </Heading>
          {place && <p className="hotel-result-place">{place}</p>}
        </div>

        <p className="hotel-result-rating">{ratingContent}</p>
      </div>

      <div className="hotel-result-price">
        <p className="hotel-price-night">
          <span className="hotel-price-from">from</span>{" "}
          <span className="search-result-price">{formatCents(hotel.cheapestRoomPrice)}</span>
          <span className="hotel-price-unit"> / night</span>
        </p>
        <p className="hotel-price-total">
          {formatCents(hotel.totalStayPrice)} for {nightsLabel}
        </p>
        <p className="hotel-price-rooms">{roomsLabel}</p>
      </div>
    </Card>
  );
}
