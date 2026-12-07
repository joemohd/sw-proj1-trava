"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Button, ButtonLink, FormField, useToast } from "@/components/ui";
import {
  ApiError,
  attachPostItinerary,
  createPost,
  POST_TITLE_MAX_LENGTH,
  updatePost,
  uploadPostImage,
  type EditablePostStatus,
  type PostResponse,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { ROUTES } from "@/lib/routes";
import { ImagePicker, type StagedImage } from "./ImagePicker";
import { ItinerarySelect } from "./ItinerarySelect";
import { TagInput } from "./TagInput";
import { expirePostCache } from "../expire-cache";

export type PostEditorFormProps =
  | {
      mode: "create";
    }
  | {
      mode: "edit";
      post: PostResponse;
      onPostChange: (nextPost: PostResponse) => void;
    };

function validateTitle(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return "Please enter a title for your post.";
  if (trimmed.length > POST_TITLE_MAX_LENGTH) {
    return `Title can be at most ${POST_TITLE_MAX_LENGTH} characters.`;
  }
  return undefined;
}

function validateBody(raw: string): string | undefined {
  if (!raw.trim()) return "Please write the body of your post.";
  return undefined;
}

/**
 * Shared editorial form for creating and editing journal posts
 * (BLG-01, BLG-04, BLG-08, BLG-10, BLG-13, GEN-02, GEN-08, GEN-13, GEN-16).
 */
export function PostEditorForm(props: PostEditorFormProps) {
  const router = useRouter();
  const { toast } = useToast();

  const titleId = useId();
  const bodyId = useId();
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const initialPost = props.mode === "edit" ? props.post : null;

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

  // Track created object URLs so every preview URL is revoked on removal or unmount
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

  const isDirty =
    props.mode === "create"
      ? Boolean(
          title.trim() ||
            body.trim() ||
            tags.length > 0 ||
            itineraryId ||
            stagedImages.length > 0,
        )
      : title !== props.post.title ||
        body !== props.post.body ||
        itineraryId !== (props.post.itineraryId ?? "") ||
        tags.length !== props.post.tags.length ||
        tags.some((t, idx) => t !== props.post.tags[idx]);

  // Warn before accidental tab close or reload with unsaved edits
  useEffect(() => {
    if (!isDirty || isSubmitting) return;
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
    if (isSubmitting) return;
    setServerErrors([]);

    if (!runValidation()) return;

    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    setSubmittingTarget(targetStatus);

    try {
      if (props.mode === "create") {
        // BLG-01: create post first, then attach staged images and itinerary
        const created = await createPost({
          title: trimmedTitle,
          body: trimmedBody,
          tags,
          status: targetStatus,
        });

        const attachmentWarnings: string[] = [];

        // BLG-10: upload staged images sequentially; collect failures without aborting
        for (const staged of stagedImages) {
          try {
            await uploadPostImage(created.id, staged.file);
          } catch (err: unknown) {
            const reason =
              err instanceof ApiError ? err.messages[0] : "upload failed";
            attachmentWarnings.push(`${staged.file.name} (${reason})`);
          }
        }

        // BLG-13: attach selected itinerary if chosen
        if (itineraryId) {
          try {
            await attachPostItinerary(created.id, itineraryId);
          } catch (err: unknown) {
            const reason =
              err instanceof ApiError
                ? err.messages[0]
                : "could not attach itinerary";
            attachmentWarnings.push(`Itinerary (${reason})`);
          }
        }

        expirePostCache(created.id);
        toast(targetStatus === "published" ? "Post published" : "Draft saved");

        if (attachmentWarnings.length > 0) {
          toast(
            `Post saved, but some attachments failed: ${attachmentWarnings.join("; ")}`,
            { duration: 7000 },
          );
        }

        const destination =
          targetStatus === "published"
            ? ROUTES.journalPost(created.id)
            : ROUTES.journalEdit(created.id);
        router.replace(destination);
        return;
      }

      // Edit mode (BLG-04, BLG-08, BLG-13)
      const previousStatus = props.post.status;
      const previousItineraryId = props.post.itineraryId ?? null;

      let updated = await updatePost(props.post.id, {
        title: trimmedTitle,
        body: trimmedBody,
        tags,
        status: targetStatus,
      });

      expirePostCache(props.post.id);
      const nextItineraryId = itineraryId || null;
      if (nextItineraryId !== previousItineraryId) {
        try {
          updated = await attachPostItinerary(props.post.id, nextItineraryId);
          expirePostCache(props.post.id);
        } catch (err: unknown) {
          // Keep the updated post text/status even if itinerary attachment failed
          props.onPostChange(updated);
          const messages =
            err instanceof ApiError
              ? err.messages
              : ["Could not update the attached itinerary."];
          setServerErrors(messages);
          toast(messages[0]);
          setSubmittingTarget(null);
          return;
        }
      }

      props.onPostChange(updated);

      if (previousStatus !== "published" && targetStatus === "published") {
        toast("Post published");
      } else if (previousStatus === "published" && targetStatus === "draft") {
        toast("Post moved to drafts");
      } else {
        toast(targetStatus === "published" ? "Changes saved" : "Draft saved");
      }
      setSubmittingTarget(null);
    } catch (err: unknown) {
      const messages =
        err instanceof ApiError
          ? err.messages
          : ["Something went wrong while saving your post. Please try again."];
      setServerErrors(messages);
      toast(messages[0]);
      setSubmittingTarget(null);
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Implicit submit (Enter) never changes visibility: new posts save as drafts,
    // existing posts keep their current status (BLG-01, BLG-04).
    void submitWithStatus(isPublished ? "published" : "draft");
  };

  const titleErrorId = `${titleId}-error`;
  const bodyErrorId = `${bodyId}-error`;

  return (
    <form className="je-form" noValidate onSubmit={handleFormSubmit}>
      {serverErrors.length > 0 && (
        <div className="je-alert" role="alert">
          <span className="error-icon" aria-hidden="true">
            !
          </span>
          <div className="je-alert-body">
            <p className="je-alert-title">Could not save your post</p>
            {serverErrors.length === 1 ? (
              <p className="je-alert-single">{serverErrors[0]}</p>
            ) : (
              <ul className="je-alert-list">
                {serverErrors.map((msg, idx) => (
                  <li key={`${idx}-${msg}`}>{msg}</li>
                ))}
              </ul>
            )}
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
              aria-invalid={titleError ? "true" : undefined}
              aria-describedby={titleError ? titleErrorId : undefined}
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
              aria-invalid={bodyError ? "true" : undefined}
              aria-describedby={bodyError ? bodyErrorId : undefined}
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
          </FormField>
        </div>

        <aside className="je-meta-col" aria-label="Post details and attachments">
          <TagInput
            tags={tags}
            onChange={setTags}
            disabled={isSubmitting}
          />

          {props.mode === "create" ? (
            <ImagePicker
              mode="create"
              stagedImages={stagedImages}
              onStageFiles={handleStageFiles}
              onRemoveStaged={handleRemoveStaged}
              disabled={isSubmitting}
            />
          ) : (
            <ImagePicker
              mode="edit"
              postId={props.post.id}
              images={props.post.images}
              onImagesChange={(nextImages) =>
                props.onPostChange({ ...props.post, images: nextImages })
              }
              disabled={isSubmitting}
            />
          )}

          <ItinerarySelect
            value={itineraryId}
            onChange={setItineraryId}
            disabled={isSubmitting}
          />
        </aside>
      </div>

      <div className="je-actions-bar">
        <ButtonLink href={ROUTES.myJournal} variant="ghost">
          Cancel
        </ButtonLink>

        <div className="je-actions-primary">
          {props.mode === "create" ? (
            <>
              <Button
                variant="secondary"
                status={submittingTarget === "draft" ? "pending" : "idle"}
                pendingLabel="Saving draft…"
                disabled={isSubmitting}
                onClick={() => void submitWithStatus("draft")}
              >
                Save as draft
              </Button>
              <Button
                type="button"
                variant="primary"
                status={submittingTarget === "published" ? "pending" : "idle"}
                pendingLabel="Publishing…"
                disabled={isSubmitting}
                onClick={() => void submitWithStatus("published")}
              >
                Publish
              </Button>
            </>
          ) : isPublished ? (
            <>
              <Button
                variant="secondary"
                status={submittingTarget === "draft" ? "pending" : "idle"}
                pendingLabel="Unpublishing…"
                disabled={isSubmitting}
                onClick={() => void submitWithStatus("draft")}
              >
                Unpublish to draft
              </Button>
              <Button
                type="submit"
                variant="primary"
                status={submittingTarget === "published" ? "pending" : "idle"}
                pendingLabel="Saving…"
                disabled={isSubmitting}
              >
                Save changes
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                status={submittingTarget === "draft" ? "pending" : "idle"}
                pendingLabel="Saving draft…"
                disabled={isSubmitting}
                onClick={() => void submitWithStatus("draft")}
              >
                Save draft
              </Button>
              <Button
                type="button"
                variant="primary"
                status={submittingTarget === "published" ? "pending" : "idle"}
                pendingLabel="Publishing…"
                disabled={isSubmitting}
                onClick={() => void submitWithStatus("published")}
              >
                Publish
              </Button>
            </>
          )}
        </div>
      </div>
    </form>
  );
}
