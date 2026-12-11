"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { ConfirmActionDialog } from "@/components/dashboard/shared/ConfirmActionDialog";
import { Button, FormField, useToast } from "@/components/ui";
import {
  ApiError,
  attachPostItinerary,
  createPost,
  POST_TITLE_MAX_LENGTH,
  updatePost,
  uploadPostImage,
  type EditablePostStatus,
  type PostResponse,
  type PublicItinerarySummary,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { ROUTES } from "@/lib/routes";
import { ImagePicker, type StagedImage } from "./ImagePicker";
import { ItinerarySelect } from "./ItinerarySelect";
import { TagInput } from "./TagInput";
import { expirePostCache } from "../expire-cache";
import { estimateReadingTime } from "../journal-helpers";

export interface CreatePostEditorFormProps {
  mode: "create";
}

export interface EditPostEditorFormProps {
  mode: "edit";
  post: PostResponse;
  onPostChange: (nextPost: PostResponse) => void;
}

export type PostEditorFormProps =
  | CreatePostEditorFormProps
  | EditPostEditorFormProps;

function validateTitle(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) {
    return "Please enter a title for your post.";
  }
  if (trimmed.length > POST_TITLE_MAX_LENGTH) {
    return `Title can be at most ${POST_TITLE_MAX_LENGTH} characters.`;
  }
  return undefined;
}

function validateBody(raw: string): string | undefined {
  if (!raw.trim()) {
    return "Please write the body of your post.";
  }
  return undefined;
}

export function PostEditorForm(props: PostEditorFormProps) {
  const router = useRouter();
  const { toast } = useToast();

  const titleId = useId();
  const bodyId = useId();
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  let initialPost: PostResponse | null;
  if (props.mode === "edit") {
    initialPost = props.post;
  } else {
    initialPost = null;
  }

  const [title, setTitle] = useState(initialPost?.title ?? "");
  const [body, setBody] = useState(initialPost?.body ?? "");
  const [tags, setTags] = useState<string[]>(initialPost?.tags ?? []);
  const [itineraryId, setItineraryId] = useState(
    initialPost?.itineraryId ?? "",
  );
  const [stagedImages, setStagedImages] = useState<StagedImage[]>([]);

  const [titleError, setTitleError] = useState<string | undefined>(undefined);
  const [bodyError, setBodyError] = useState<string | undefined>(undefined);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [submittingTarget, setSubmittingTarget] =
    useState<EditablePostStatus | null>(null);
  const [unpublishOpen, setUnpublishOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [itineraryVisibilities, setItineraryVisibilities] = useState<
    Record<string, string>
  >({});

  const handleItinerariesLoaded = useCallback(
    (items: PublicItinerarySummary[]) => {
      const next: Record<string, string> = {};
      for (const item of items) {
        next[item.id] = item.visibility.toLowerCase();
      }
      setItineraryVisibilities(next);
    },
    [],
  );

  const objectUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  const isSubmitting = submittingTarget !== null;
  const isPublished =
    props.mode === "edit" && props.post.status === "published";

  let isDirty: boolean;
  if (props.mode === "create") {
    isDirty = Boolean(
      title.trim() ||
        body.trim() ||
        tags.length > 0 ||
        itineraryId ||
        stagedImages.length > 0,
    );
  } else {
    isDirty =
      title !== props.post.title ||
      body !== props.post.body ||
      itineraryId !== (props.post.itineraryId ?? "") ||
      tags.length !== props.post.tags.length ||
      tags.some((t, idx) => t !== props.post.tags[idx]);
  }

  useEffect(() => {
    if (!isDirty || isSubmitting) {
      return;
    }
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isDirty, isSubmitting]);

  const handleStageFiles = (files: File[]) => {
    const next: StagedImage[] = files.map((file, idx) => {
      const previewUrl = URL.createObjectURL(file);
      objectUrlsRef.current.add(previewUrl);
      return {
        id: `staged-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl,
      };
    });
    setStagedImages((prev) => [...prev, ...next]);
  };

  const handleRemoveStaged = (stagedId: string) => {
    setStagedImages((prev) => {
      const target = prev.find((item) => item.id === stagedId);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        objectUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((item) => item.id !== stagedId);
    });
  };

  const runValidation = (): boolean => {
    const nextTitleErr = validateTitle(title);
    const nextBodyErr = validateBody(body);

    setTitleError(nextTitleErr);
    setBodyError(nextBodyErr);

    if (nextTitleErr) {
      titleRef.current?.focus();
      return false;
    }
    if (nextBodyErr) {
      bodyRef.current?.focus();
      return false;
    }
    return true;
  };

  const submitWithStatus = async (targetStatus: EditablePostStatus) => {
    if (isSubmitting) {
      return;
    }
    setServerErrors([]);

    if (!runValidation()) {
      return;
    }

    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    setSubmittingTarget(targetStatus);

    try {
      if (props.mode === "create") {
        const created = await createPost({
          title: trimmedTitle,
          body: trimmedBody,
          tags,
          // BLG-10/13: uploads belong to an existing post. Prepare privately first.
          status: "draft",
        });

        const attachmentWarnings: string[] = [];

        for (const staged of stagedImages) {
          try {
            await uploadPostImage(created.id, staged.file);
          } catch (err: unknown) {
            let reason: string;
            if (err instanceof ApiError) {
              reason = err.messages[0];
            } else {
              reason = "upload failed";
            }
            attachmentWarnings.push(`${staged.file.name} (${reason})`);
          }
        }

        if (itineraryId) {
          try {
            await attachPostItinerary(created.id, itineraryId);
          } catch (err: unknown) {
            let reason: string;
            if (err instanceof ApiError) {
              reason = err.messages[0];
            } else {
              reason = "could not attach itinerary";
            }
            attachmentWarnings.push(`Itinerary (${reason})`);
          }
        }

        let published = false;
        if (targetStatus === "published" && attachmentWarnings.length === 0) {
          try {
            await updatePost(created.id, { status: "published" });
            published = true;
          } catch {
            // The draft exists; reopen it rather than creating another on retry.
            attachmentWarnings.push("publish");
          }
        }
        expirePostCache(created.id);
        toast(published ? "Post published" : "Draft saved");

        const editPath = ROUTES.journalEdit(created.id);
        const recovery = attachmentWarnings.includes("publish")
          ? "publish" : attachmentWarnings.length > 0 ? "attachments" : "";
        const destination = published
          ? ROUTES.journalPost(created.id)
          : recovery ? `${editPath}?resume=${recovery}` : editPath;
        router.replace(destination);
        return;
      }

      const previousStatus = props.post.status;
      const previousItineraryId = props.post.itineraryId ?? null;

      let updated = await updatePost(props.post.id, {
        title: trimmedTitle,
        body: trimmedBody,
        tags,
        status: previousStatus === "draft" && targetStatus === "published" ? "draft" : targetStatus,
      });

      expirePostCache(props.post.id);
      const nextItineraryId = itineraryId || null;
      if (nextItineraryId !== previousItineraryId) {
        try {
          updated = await attachPostItinerary(props.post.id, nextItineraryId);
          expirePostCache(props.post.id);
        } catch (err: unknown) {
          props.onPostChange(updated);
          let messages: string[];
          if (err instanceof ApiError) {
            messages = err.messages;
          } else {
            messages = ["Could not update the attached itinerary."];
          }
          setServerErrors(messages);
          toast(messages[0]);
          setSubmittingTarget(null);
          return;
        }
      }

      if (previousStatus === "draft" && targetStatus === "published") {
        updated = await updatePost(props.post.id, { status: "published" });
        expirePostCache(props.post.id);
      }
      props.onPostChange(updated);

      if (previousStatus !== "published" && targetStatus === "published") {
        toast("Post published");
      } else if (previousStatus === "published" && targetStatus === "draft") {
        toast("Post moved to drafts");
      } else if (targetStatus === "published") {
        toast("Changes saved");
      } else {
        toast("Draft saved");
      }
      setSubmittingTarget(null);
    } catch (err: unknown) {
      let messages: string[];
      if (err instanceof ApiError) {
        messages = err.messages;
      } else {
        messages = [
          "Something went wrong while saving your post. Please try again.",
        ];
      }
      setServerErrors(messages);
      toast(messages[0]);
      setSubmittingTarget(null);
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPublished) {
      void submitWithStatus("published");
    } else {
      void submitWithStatus("draft");
    }
  };

  const titleErrorId = `${titleId}-error`;
  const bodyErrorId = `${bodyId}-error`;

  let titleAriaInvalid: "true" | undefined;
  let titleAriaDescribedBy: string | undefined;
  if (titleError) {
    titleAriaInvalid = "true";
    titleAriaDescribedBy = titleErrorId;
  }

  let bodyAriaInvalid: "true" | undefined;
  let bodyAriaDescribedBy: string | undefined;
  if (bodyError) {
    bodyAriaInvalid = "true";
    bodyAriaDescribedBy = bodyErrorId;
  }

  let serverErrorsContent: ReactNode;
  if (serverErrors.length === 1) {
    serverErrorsContent = (
      <p className="je-alert-single">{serverErrors[0]}</p>
    );
  } else {
    serverErrorsContent = (
      <ul className="je-alert-list">
        {serverErrors.map((msg, idx) => (
          <li key={`${idx}-${msg}`}>{msg}</li>
        ))}
      </ul>
    );
  }

  let draftButtonStatus: "pending" | "idle" = "idle";
  if (submittingTarget === "draft") {
    draftButtonStatus = "pending";
  }

  let publishedButtonStatus: "pending" | "idle" = "idle";
  if (submittingTarget === "published") {
    publishedButtonStatus = "pending";
  }

  let imagePickerSection: ReactNode;
  let primaryActions: ReactNode;
  if (props.mode === "create") {
    imagePickerSection = (
      <ImagePicker
        mode="create"
        stagedImages={stagedImages}
        onStageFiles={handleStageFiles}
        onRemoveStaged={handleRemoveStaged}
        disabled={isSubmitting}
      />
    );
    primaryActions = (
      <>
        <Button
          variant="secondary"
          status={draftButtonStatus}
          pendingLabel="Saving draft…"
          disabled={isSubmitting}
          onClick={() => void submitWithStatus("draft")}
        >
          Save as draft
        </Button>
        <Button
          type="button"
          variant="primary"
          status={publishedButtonStatus}
          pendingLabel="Publishing…"
          disabled={isSubmitting}
          onClick={() => void submitWithStatus("published")}
        >
          Publish
        </Button>
      </>
    );
  } else {
    const editPost = props.post;
    const onPostChange = props.onPostChange;
    imagePickerSection = (
      <ImagePicker
        mode="edit"
        postId={editPost.id}
        images={editPost.images}
        onImagesChange={(nextImages) =>
          onPostChange({ ...editPost, images: nextImages })
        }
        disabled={isSubmitting}
      />
    );

    if (isPublished) {
      primaryActions = (
        <>
          <Button
            variant="secondary"
            status={draftButtonStatus}
            pendingLabel="Unpublishing…"
            disabled={isSubmitting}
            onClick={() => setUnpublishOpen(true)}
          >
            Unpublish to draft
          </Button>
          <Button
            type="submit"
            variant="primary"
            status={publishedButtonStatus}
            pendingLabel="Saving…"
            disabled={isSubmitting}
          >
            Save changes
          </Button>
        </>
      );
    } else {
      primaryActions = (
        <>
          <Button
            variant="secondary"
            status={draftButtonStatus}
            pendingLabel="Saving draft…"
            disabled={isSubmitting}
            onClick={() => void submitWithStatus("draft")}
          >
            Save draft
          </Button>
          <Button
            type="button"
            variant="primary"
            status={publishedButtonStatus}
            pendingLabel="Publishing…"
            disabled={isSubmitting}
            onClick={() => void submitWithStatus("published")}
          >
            Publish
          </Button>
        </>
      );
    }
  }

  const trimmedStoryBody = body.trim();
  let wordCount = 0;
  if (trimmedStoryBody.length > 0) {
    wordCount = trimmedStoryBody.split(/\s+/).length;
  }
  let wordLabel: string;
  if (wordCount === 1) {
    wordLabel = "1 word";
  } else {
    wordLabel = `${wordCount} words`;
  }
  let readingTimeSummary: string;
  if (wordCount === 0) {
    readingTimeSummary = "0 words";
  } else {
    readingTimeSummary = `${wordLabel} · ${estimateReadingTime(body)}`;
  }

  let selectedItineraryVisibility: string | null = null;
  if (itineraryId && itineraryVisibilities[itineraryId]) {
    selectedItineraryVisibility = itineraryVisibilities[itineraryId];
  }
  const isPrivateItineraryAttached =
    Boolean(itineraryId) &&
    selectedItineraryVisibility !== null &&
    selectedItineraryVisibility !== "public";

  return (
    <form className="je-form" noValidate onSubmit={handleFormSubmit}>
      {serverErrors.length > 0 && (
        <div className="je-alert" role="alert">
          <span className="error-icon" aria-hidden="true">
            !
          </span>
          <div className="je-alert-body">
            <p className="je-alert-title">Could not save your post</p>
            {serverErrorsContent}
          </div>
        </div>
      )}

      <div className="je-editor-grid">
        <div className="je-writing-col">
          <FormField
            label="Title"
            htmlFor={titleId}
            error={titleError}
            errorId={titleErrorId}
            counter={{ current: title.length, max: POST_TITLE_MAX_LENGTH }}
          >
            <input
              ref={titleRef}
              id={titleId}
              type="text"
              className={cn(
                "input je-title-input",
                titleError && "is-invalid",
              )}
              value={title}
              maxLength={POST_TITLE_MAX_LENGTH}
              disabled={isSubmitting}
              placeholder="A memorable title for your story"
              aria-required="true"
              aria-invalid={titleAriaInvalid}
              aria-describedby={titleAriaDescribedBy}
              onChange={(event) => {
                const next = event.target.value;
                setTitle(next);
                if (titleError && !validateTitle(next)) {
                  setTitleError(undefined);
                }
              }}
              onBlur={() => {
                if (title.length > 0 || titleError) {
                  setTitleError(validateTitle(title));
                }
              }}
            />
          </FormField>

          <FormField
            label="Story"
            htmlFor={bodyId}
            error={bodyError}
            errorId={bodyErrorId}
          >
            <textarea
              ref={bodyRef}
              id={bodyId}
              className={cn(
                "input textarea je-body-textarea",
                bodyError && "is-invalid",
              )}
              value={body}
              disabled={isSubmitting}
              placeholder="Write your field notes, impressions, and practical details…"
              aria-required="true"
              aria-invalid={bodyAriaInvalid}
              aria-describedby={bodyAriaDescribedBy}
              onChange={(event) => {
                const next = event.target.value;
                setBody(next);
                if (bodyError && !validateBody(next)) {
                  setBodyError(undefined);
                }
              }}
              onBlur={() => {
                if (body.length > 0 || bodyError) {
                  setBodyError(validateBody(body));
                }
              }}
            />
            <div className="je-body-meta">
              <span>Blank lines start new paragraphs</span>
              <span className="tabular-val" aria-live="polite">
                {readingTimeSummary}
              </span>
            </div>
          </FormField>
        </div>

        <aside className="je-meta-col" aria-label="Post details and attachments">
          <TagInput
            tags={tags}
            onChange={setTags}
            disabled={isSubmitting}
          />

          {imagePickerSection}

          <ItinerarySelect
            value={itineraryId}
            onChange={setItineraryId}
            onItinerariesLoaded={handleItinerariesLoaded}
            disabled={isSubmitting}
          />

          {isPrivateItineraryAttached && (
            <p className="je-itinerary-notice" role="status">
              This itinerary is currently private. Publishing this story will
              keep the itinerary callout hidden from readers until you make the
              itinerary public.
            </p>
          )}
        </aside>
      </div>

      <div className="je-actions-bar">
        <Button
          type="button"
          variant="ghost"
          disabled={isSubmitting}
          onClick={() => {
            if (isDirty) {
              setDiscardOpen(true);
            } else {
              router.push(ROUTES.myJournal);
            }
          }}
        >
          Cancel
        </Button>

        <div className="je-actions-primary">{primaryActions}</div>
      </div>

      <ConfirmActionDialog
        open={unpublishOpen}
        onOpenChange={setUnpublishOpen}
        label="Unpublish Post"
        title="Move this post back to drafts?"
        description="Unpublishing removes this story from public search and reader links until you publish it again."
        confirmLabel="Unpublish to draft"
        destructive
        onConfirm={async () => {
          await submitWithStatus("draft");
        }}
      />

      <ConfirmActionDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        label="Unsaved Changes"
        title="Discard your unsaved changes?"
        description="Your edits to this post have not been saved and will be lost if you leave now."
        confirmLabel="Discard changes"
        destructive
        onConfirm={async () => {
          router.push(ROUTES.myJournal);
        }}
      />
    </form>
  );
}
