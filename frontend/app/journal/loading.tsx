import "@/styles/journal.css";
import { PostListSkeleton } from "@/components/journal/PostListSkeleton";
import { PublicShell } from "@/components/layout/PublicShell";
import { SkeletonLine } from "@/components/ui";

export default function JournalLoading() {
  return (
    <PublicShell mainLabel="Loading travel journal">
      <section className="journal-page-header">
        <div className="app-container">
          <div className="grid measure-medium gap-3">
            <SkeletonLine variant="short" />
            <SkeletonLine variant="title" />
            <SkeletonLine />
          </div>
        </div>
      </section>

      <section className="journal-section">
        <div className="app-container">
          <PostListSkeleton count={5} />
        </div>
      </section>
    </PublicShell>
  );
}
