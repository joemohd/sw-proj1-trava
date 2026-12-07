import "@/styles/journal-editor.css";
import type { Metadata } from "next";
import { NewPostView } from "@/components/journal/editor/NewPostView";

export const metadata: Metadata = {
  title: "New post — Journal — Trava",
  description: "Write a new draft or story for Trava Journal.",
  robots: { index: false },
};

export default function NewJournalPostPage() {
  return <NewPostView />;
}
