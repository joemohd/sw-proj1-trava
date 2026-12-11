import type { ReactNode } from "react";
import { Card, CardStretchedLink, HotelIcon, StarRating } from "@/components/ui";
import "@/styles/hotels.css";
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
  headingLevel = "h2",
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
    <HotelResultCardLayout
      href={ROUTES.hotel(hotel.id, stay)}
      title={hotel.name}
      headingLevel={headingLevel}
      imageUrl={cover}
      placeholder={<HotelIcon size={28} />}
      leading={<StarClass stars={hotel.starClass} />}
      summary={place && <p className="hotel-result-place">{place}</p>}
      meta={<p className="hotel-result-rating">{ratingContent}</p>}
      fare={
        <>
          <p className="hotel-price-night">
            <span className="hotel-price-from">from</span>{" "}
            <span className="search-result-price">{formatCents(hotel.cheapestRoomPrice)}</span>
            <span className="hotel-price-unit"> / night</span>
          </p>
          <p className="hotel-price-total">
            {formatCents(hotel.totalStayPrice)} for {nightsLabel}
          </p>
          <p className="hotel-price-rooms">{roomsLabel}</p>
        </>
      }
    />
  );
}

interface HotelResultCardLayoutProps {
  href: string;
  title: string;
  headingLevel?: "h2" | "h3";
  linkContext?: string;
  imageUrl?: string | null;
  placeholder: ReactNode;
  leading?: ReactNode;
  summary?: ReactNode;
  meta?: ReactNode;
  fare: ReactNode;
}

export function HotelResultCardLayout({
  href,
  title,
  headingLevel: Title = "h2",
  linkContext,
  imageUrl,
  placeholder,
  leading,
  summary,
  meta,
  fare,
}: HotelResultCardLayoutProps) {
  let media = <div className="hotel-result-placeholder" aria-hidden="true">{placeholder}</div>;
  if (imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- Provider images can be hosted outside next/image's remote patterns.
    media = <img src={imageUrl} alt="" loading="lazy" decoding="async" />;
  }

  return (
    <Card interactive as="article" className="search-result-card hotel-result">
      <div className="hotel-result-media">{media}</div>
      <div className="hotel-result-body">
        <div className="hotel-result-heading">
          {leading}
          <Title className="hotel-result-name">
            <CardStretchedLink href={href}>
              {title}
              {linkContext && <span className="sr-only"> {linkContext}</span>}
            </CardStretchedLink>
          </Title>
          {summary}
        </div>
        {meta}
      </div>
      <div className="hotel-result-price">{fare}</div>
    </Card>
  );
}
