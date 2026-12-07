import "@/styles/journal-editor.css";
import type { Metadata } from "next";
import { MyPostsView } from "@/components/journal/mine/MyPostsView";

export const metadata: Metadata = {
  title: "My posts — Trava Journal",
  description: "Manage your drafts and published posts on Trava Journal.",
  robots: { index: false },
};

export default function MyJournalPostsPage() {
  return <MyPostsView />;
}
