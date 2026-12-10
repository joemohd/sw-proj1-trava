import { Card, CardStretchedLink, HotelIcon } from "@/components/ui";
import type { HotelSearchItem } from "@/lib/api";
import { formatCents } from "@/lib/format";
import { ROUTES, type HotelStayQuery } from "@/lib/routes";

export interface HotelResultCardProps {
  hotel: HotelSearchItem;
  stay: HotelStayQuery;
  /** Heading level inside the results list. */
  headingLevel?: "h2" | "h3";
}

/** "★★★★☆" plus an accessible text equivalent (HTL-02 star class). */
export function StarClass({ stars }: { stars: number }) {
  const count = Math.max(0, Math.min(5, Math.round(stars)));
  return (
    <span className="hotel-stars" aria-label={`${count}-star hotel`}>
      <span aria-hidden="true">{"★".repeat(count)}</span>
      <span aria-hidden="true" className="hotel-stars-empty">
        {"★".repeat(5 - count)}
      </span>
    </span>
  );
}

export function formatRating(rating: number): string | null {
  return rating > 0 ? rating.toFixed(1) : null;
}

/**
 * One search result (HTL-11): photo, name, place, star class, guest rating,
 * cheapest qualifying nightly price and the total for the stay (PAY-04).
 */
export function HotelResultCard({
  hotel,
  stay,
  headingLevel: Heading = "h2",
}: HotelResultCardProps) {
  const cover = hotel.imageUrls[0];
  const place = [hotel.city, hotel.country].filter(Boolean).join(", ");
  const rating = formatRating(hotel.averageRating);
  const nightsLabel = `${hotel.nights} ${hotel.nights === 1 ? "night" : "nights"}`;
  const roomsLabel = `${hotel.freeRoomsCount} ${hotel.freeRoomsCount === 1 ? "room" : "rooms"} free`;

  return (
    <Card as="article" interactive className="hotel-result">
      <div className="hotel-result-media">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- hotel photos are hosted by the backend/Cloudinary outside next/image remotePatterns
          <img src={cover} alt="" loading="lazy" decoding="async" />
        ) : (
          <div className="hotel-result-placeholder" aria-hidden="true">
            <HotelIcon size={28} />
          </div>
        )}
      </div>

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

        <p className="hotel-result-rating">
          {rating ? (
            <>
              <span className="hotel-rating-score">{rating}</span>
              <span className="hotel-rating-scale"> / 5 guest rating</span>
            </>
          ) : (
            <span className="hotel-rating-scale">Not yet rated</span>
          )}
        </p>
      </div>

      <div className="hotel-result-price">
        <p className="hotel-price-night">
          <span className="hotel-price-from">from</span>{" "}
          <span className="hotel-price-amount">{formatCents(hotel.cheapestRoomPrice)}</span>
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
