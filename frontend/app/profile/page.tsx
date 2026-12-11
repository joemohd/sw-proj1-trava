import "@/styles/auth.css";
import type { Metadata } from "next";
import { ProfileView } from "@/components/auth/ProfileView";

export const metadata: Metadata = {
  title: "Profile & preferences — Trava",
  robots: { index: false },
};

export default function ProfilePage() {
  return <ProfileView />;
}
