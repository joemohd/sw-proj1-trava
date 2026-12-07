"use client";

import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import { Breadcrumbs, Heading } from "@/components/ui";
import { ROUTES } from "@/lib/routes";
import { PostEditorForm } from "./PostEditorForm";

/**
 * Authenticated view for /journal/new (ACC-10, BLG-01).
 */
export function NewPostView() {
  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Write a journal post">
      {() => (
        <div className="app-container je-page">
          <header className="je-header">
            <div className="je-header-copy">
              <Breadcrumbs
                items={[
                  { label: "Journal", href: ROUTES.journal },
                  { label: "My posts", href: ROUTES.myJournal },
                  { label: "New post" },
                ]}
              />
              <Heading as="h1">Write a post</Heading>
            </div>
          </header>

          <PostEditorForm mode="create" />
        </div>
      )}
    </AuthenticatedShell>
  );
}
