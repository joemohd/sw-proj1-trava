import "@/styles/journal-editor.css";
import type { Metadata } from "next";
import { Suspense } from "react";
import { EditPostView } from "@/components/journal/editor/EditPostView";
import { SkeletonBlock, SkeletonLine } from "@/components/ui";

export const metadata: Metadata = {
  title: "Edit post — Journal — Trava",
  description: "Edit your Trava Journal draft or published story.",
  robots: { index: false },
};

interface EditJournalPostRouteParams {
  id: string;
}

interface EditJournalPostSearchParams {
  resume?: string | string[];
}

interface EditJournalPostPageProps {
  params: Promise<EditJournalPostRouteParams>;
  searchParams: Promise<EditJournalPostSearchParams>;
}

function EditPostPageFallback() {
  return (
    <div className="app-container je-page" aria-busy="true">
      <div className="je-editor-skeleton">
        <SkeletonLine variant="short" />
        <SkeletonLine variant="title" />
        <SkeletonBlock className="je-skeleton-body" />
      </div>
    </div>
  );
}

async function EditPostParamsBridge({ params, searchParams }: EditJournalPostPageProps) {
  const [{ id }, { resume }] = await Promise.all([params, searchParams]);
  return <EditPostView postId={id} recovery={resume === "attachments" || resume === "publish" ? resume : undefined} />;
}

export default function EditJournalPostPage({
  params,
  searchParams,
}: EditJournalPostPageProps) {
  return (
    <Suspense fallback={<EditPostPageFallback />}>
      <EditPostParamsBridge params={params} searchParams={searchParams} />
    </Suspense>
  );
}
