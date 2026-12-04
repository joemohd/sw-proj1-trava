import type { Metadata } from "next";
import { DesignSystemShowcase } from "./DesignSystemShowcase";

export const metadata: Metadata = {
  title: "Trava — Component Library",
  description: "Interactive verification showcase for Trava's formalised Next.js component library.",
};

export default function DesignSystemPage() {
  return <DesignSystemShowcase />;
}
