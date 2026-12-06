import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/RegisterForm";

export const metadata: Metadata = {
  title: "Create account — Trava",
  description: "Create a Trava account to book flights, stays, and share itineraries.",
};

export default function RegisterPage() {
  return <RegisterForm />;
}
