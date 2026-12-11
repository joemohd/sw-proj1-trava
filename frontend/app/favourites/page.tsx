import type { Metadata } from "next";
import { FavouritesClient } from "@/components/favourites/FavouritesClient";

export const metadata: Metadata = {
  title: "Favourites — Trava",
  description: "Your saved hotels and public itineraries on Trava.",
};

export default function FavouritesPage() {
  return <FavouritesClient />;
}
