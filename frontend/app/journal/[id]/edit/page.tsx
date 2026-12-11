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

interface EditJournalPostPageProps {
  params: Promise<EditJournalPostRouteParams>;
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

async function EditPostParamsBridge({ params }: EditJournalPostPageProps) {
  const { id } = await params;
  return <EditPostView postId={id} />;
}

export default function EditJournalPostPage({
  params,
}: EditJournalPostPageProps) {
  return (
    <Suspense fallback={<EditPostPageFallback />}>
      <EditPostParamsBridge params={params} />
    </Suspense>
  );
}
