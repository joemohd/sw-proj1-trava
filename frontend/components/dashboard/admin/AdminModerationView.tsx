"use client";

import "@/styles/role-workspace.css";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Button,
  EmptyState,
  Input,
  Pagination,
  SegmentedControl,
  SkeletonBlock,
  Tag,
  useToast,
} from "@/components/ui";
import {
  ApiError,
  deleteAdminContent,
  hideAdminContent,
  listAdminReports,
  previewAdminContent,
  resolveAdminReport,
  type AdminContentPreview,
  type AdminReportEntry,
  type ModeratedContentType,
  type ReportResolution,
  type ReportStatus,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatShortDate } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import {
  ConfirmActionDialog,
  DropdownSelect,
  ErrorPanel,
  readUrlQueryParams,
  RolePageHeader,
  StatusBadge,
  syncUrlQueryParams,
} from "../shared";

const REPORT_STATUS_OPTIONS = [
  { value: "open", label: "Open reports" },
  { value: "dismissed", label: "Dismissed" },
  { value: "hidden", label: "Hidden" },
  { value: "deleted", label: "Deleted" },
];

const VALID_REPORT_STATUSES: ReadonlySet<string> = new Set([
  "open",
  "dismissed",
  "hidden",
  "deleted",
]);

const CONTENT_TYPE_OPTIONS = [
  { value: "", label: "All content types" },
  { value: "post", label: "Blog Post" },
  { value: "comment", label: "Comment" },
  { value: "review", label: "Hotel Review" },
  { value: "itinerary", label: "Itinerary" },
];

interface ResolveReportTarget {
  report: AdminReportEntry;
  action: ReportResolution;
}

interface DirectModerationTarget {
  type: ModeratedContentType;
  id: string;
  action: "hide" | "delete";
  preview: AdminContentPreview;
}

export function AdminModerationView() {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<ReportStatus>("open");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [hydrated, setHydrated] = useState(false);

  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reports, setReports] = useState<AdminReportEntry[]>([]);
  const [total, setTotal] = useState(0);

  const [resolveTarget, setResolveTarget] =
    useState<ResolveReportTarget | null>(null);

  const [directType, setDirectType] = useState<ModeratedContentType>("post");
  const [directId, setDirectId] = useState("");
  const [directIdError, setDirectIdError] = useState<string | undefined>(
    undefined,
  );
  const [previewing, setPreviewing] = useState(false);
  const [directAction, setDirectAction] = useState<"hide" | "delete">("hide");
  const [directTarget, setDirectTarget] =
    useState<DirectModerationTarget | null>(null);

  useEffect(() => {
    const params = readUrlQueryParams();
    const initialPage = Math.max(1, Number(params.get("page") ?? 1) || 1);
    const rawStatus = params.get("status") ?? "open";
    let initialStatus: ReportStatus = "open";
    if (VALID_REPORT_STATUSES.has(rawStatus)) {
      initialStatus = rawStatus as ReportStatus;
    }
    const initialType = params.get("targetType") ?? "";
    void Promise.resolve().then(() => {
      setPage(initialPage);
      setStatusFilter(initialStatus);
      setTypeFilter(initialType);
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    let queryStatus: string | undefined = statusFilter;
    if (statusFilter === "open") {
      queryStatus = undefined;
    }
    syncUrlQueryParams({
      page,
      status: queryStatus,
      targetType: typeFilter,
    });
  }, [hydrated, page, statusFilter, typeFilter]);

  const loadReports = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await listAdminReports(
          {
            page,
            status: statusFilter,
            targetType: (typeFilter || undefined) as
              | ModeratedContentType
              | undefined,
          },
          { signal },
        );
        if (signal?.aborted) {
          return;
        }
        setReports(res.items);
        setTotal(res.total);
        setError(null);
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        let errorMessage = "Could not load content reports.";
        if (err instanceof ApiError) {
          errorMessage = err.message;
        }
        setError(errorMessage);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setUpdating(false);
        }
      }
    },
    [page, statusFilter, typeFilter],
  );

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    const controller = new AbortController();
    void Promise.resolve().then(() => loadReports(controller.signal));
    return () => controller.abort();
  }, [hydrated, loadReports]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadReports();
  };

  const handleResetFilters = () => {
    setUpdating(true);
    setStatusFilter("open");
    setTypeFilter("");
    setPage(1);
  };

  const handleConfirmResolve = async (note: string) => {
    if (!resolveTarget) {
      return;
    }
    await resolveAdminReport(
      resolveTarget.report.id,
      resolveTarget.action,
      note || undefined,
    );
    let label = "Content permanently deleted and report resolved.";
    if (resolveTarget.action === "dismiss") {
      label = "Report dismissed.";
    } else if (resolveTarget.action === "hide") {
      label = "Content hidden (visible only to author and admins).";
    }
    toast(label);
    setUpdating(true);
    void loadReports();
  };

  const handleOpenDirectModeration = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = directId.trim();
    if (!/^[a-fA-F0-9]{24}$/.test(trimmed)) {
      setDirectIdError("Enter a valid 24-character content ID.");
      return;
    }
    setDirectIdError(undefined);
    if (previewing) {
      return;
    }
    setPreviewing(true);
    try {
      const preview = await previewAdminContent(directType, trimmed);
      setDirectTarget({
        type: directType,
        id: trimmed,
        action: directAction,
        preview,
      });
    } catch (err) {
      let errorMessage = "Couldn’t load this item. Try again.";
      if (err instanceof ApiError) {
        errorMessage = err.message;
      }
      setDirectIdError(errorMessage);
    } finally {
      setPreviewing(false);
    }
  };

  const handleConfirmDirectModeration = async (reason: string) => {
    if (!directTarget) {
      return;
    }
    if (directTarget.action === "hide") {
      const res = await hideAdminContent(
        directTarget.type,
        directTarget.id,
        reason || undefined,
      );
      toast(res.message || "Content hidden.");
    } else {
      const res = await deleteAdminContent(
        directTarget.type,
        directTarget.id,
        reason || undefined,
      );
      toast(res.message || "Content permanently deleted.");
    }
    setDirectId("");
    setUpdating(true);
    void loadReports();
  };

  const hasActiveFilters = statusFilter !== "open" || Boolean(typeFilter);

  let emptyAction: ReactNode = null;
  if (hasActiveFilters) {
    emptyAction = (
      <Button variant="secondary" size="sm" onClick={handleResetFilters}>
        Reset filters
      </Button>
    );
  }

  let reportsContent: ReactNode;
  if (loading) {
    reportsContent = <SkeletonBlock className="role-skeleton-md" />;
  } else if (error) {
    reportsContent = <ErrorPanel message={error} onRetry={handleRetry} />;
  } else if (reports.length === 0) {
    reportsContent = (
      <div
        className={cn(updating && "role-table-updating")}
        aria-busy={updating}
      >
        {updating && (
          <div
            className="role-updating-indicator mb-2"
            role="status"
            aria-live="polite"
          >
            Updating…
          </div>
        )}
        <EmptyState
          title={`No ${statusFilter} reports`}
          description="There are no reports matching the selected status and content type."
          action={emptyAction}
        />
      </div>
    );
  } else {
    reportsContent = (
      <div
        className={cn("role-stack", updating && "role-table-updating")}
        aria-busy={updating}
      >
        {updating && (
          <div
            className="role-updating-indicator"
            role="status"
            aria-live="polite"
          >
            Updating…
          </div>
        )}
        {reports.map((report) => {
          let targetSummary = "Target content has already been deleted";
          if (report.target.exists) {
            targetSummary =
              report.target.summary || "No text preview available";
          }

          let reporterLabel = report.reporterId;
          if (report.reporter) {
            reporterLabel = `${report.reporter.fullName} (${report.reporter.email})`;
          }

          let inspectHref: string | null = null;
          let inspectLabel = "";
          if (report.target.exists) {
            if (report.targetType === "post") {
              inspectHref = ROUTES.journalPost(report.targetId);
              inspectLabel = "Inspect post";
            } else if (report.targetType === "itinerary") {
              inspectHref = ROUTES.itinerary(report.targetId);
              inspectLabel = "Inspect itinerary";
            } else if (report.targetType === "comment" && report.target.parentId) {
              inspectHref = `${ROUTES.journalPost(report.target.parentId)}#comments`;
              inspectLabel = "View discussion";
            } else if (report.targetType === "review" && report.target.parentId) {
              inspectHref = `${ROUTES.hotel(report.target.parentId)}#reviews`;
              inspectLabel = "View hotel reviews";
            }
          }

          const shortTargetId = report.targetId.slice(-8);

          return (
            <article key={report.id} className="role-panel">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag>{report.targetType}</Tag>
                    <StatusBadge status={report.status} />
                    {report.target.isHidden && <Tag>Hidden</Tag>}
                    <span className="code-mono text-text-muted">
                      #{shortTargetId}
                    </span>
                    {inspectHref && (
                      <Link
                        href={inspectHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="dash-card-link text-xs"
                      >
                        {inspectLabel} ↗
                      </Link>
                    )}
                  </div>
                  <p className="m-0 mt-2 text-sm font-medium text-text-primary">
                    {targetSummary}
                  </p>
                  <p className="m-0 mt-1 text-sm text-text-secondary">
                    <strong>Reason:</strong> {report.reason}
                  </p>
                  <p className="m-0 mt-1 text-xs text-text-muted">
                    Reported by {reporterLabel} on{" "}
                    {formatShortDate(report.createdAt)}
                    {report.target.authorId && (
                      <>
                        {" · "}Author ID{" "}
                        <span className="code-mono">
                          #{report.target.authorId.slice(-8)}
                        </span>
                      </>
                    )}
                  </p>
                  {report.resolutionNote && (
                    <p className="m-0 mt-2 text-xs text-text-secondary">
                      <strong>Resolution note:</strong>{" "}
                      {report.resolutionNote}
                    </p>
                  )}
                </div>

                {report.status === "open" && (
                  <div className="role-actions-row">
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`Dismiss report for ${report.targetType} ${shortTargetId}`}
                      onClick={() =>
                        setResolveTarget({ report, action: "dismiss" })
                      }
                    >
                      Dismiss
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!report.target.exists}
                      aria-label={`Hide reported ${report.targetType} ${shortTargetId}`}
                      onClick={() =>
                        setResolveTarget({ report, action: "hide" })
                      }
                    >
                      Hide content
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={!report.target.exists}
                      aria-label={`Delete reported ${report.targetType} ${shortTargetId}`}
                      onClick={() =>
                        setResolveTarget({ report, action: "delete" })
                      }
                    >
                      Delete content
                    </Button>
                  </div>
                )}
              </div>
            </article>
          );
        })}

        <Pagination
          page={page}
          totalItems={total}
          onPageChange={(nextPage) => {
            setUpdating(true);
            setPage(nextPage);
          }}
          ariaLabel="Moderation reports pagination"
        />
      </div>
    );
  }

  let previewButtonStatus: "pending" | "idle" = "idle";
  if (previewing) {
    previewButtonStatus = "pending";
  }

  let resolveDialogTitle = "Permanently delete reported content?";
  let resolveDialogDescription =
    "This permanently deletes the reported content item, resolves any open reports on it, and records the action in the audit log.";
  let resolveConfirmLabel = "Delete permanently";
  if (resolveTarget?.action === "dismiss") {
    resolveDialogTitle = "Dismiss this report?";
    resolveDialogDescription =
      "The report will be marked dismissed and the content will remain publicly visible.";
    resolveConfirmLabel = "Dismiss report";
  } else if (resolveTarget?.action === "hide") {
    resolveDialogTitle = "Hide reported content?";
    resolveDialogDescription =
      "Hidden content will only remain visible to its author and administrators. This action is logged.";
    resolveConfirmLabel = "Hide content";
  }

  let moderationStatusLabel = "Not hidden";
  if (directTarget?.preview.isHidden) {
    moderationStatusLabel = "Hidden";
  }

  let directDialogLabel = "Direct Deletion";
  let directDialogTitle = "Permanently delete this item?";
  let directDialogActionNote =
    "This resolves any open reports on the item. It cannot be undone.";
  let directDialogConfirmLabel = "Delete permanently";
  if (directTarget?.action === "hide") {
    directDialogLabel = "Direct Hide";
    directDialogTitle = "Hide this item?";
    directDialogActionNote =
      "Hidden content will only remain visible to its author and administrators, and resolves any open reports on it.";
    directDialogConfirmLabel = "Hide content";
  }

  return (
    <AuthenticatedShell allowedRoles={["admin"]} mainLabel="Content moderation">
      {() => (
        <div className="role-shell">
          <RolePageHeader
            kicker="Administration · Moderation"
            title="Content Moderation"
            subtitle="Review user-submitted reports on posts, comments, hotel reviews, and itineraries, or hide or delete violating content directly."
          />

          <div className="role-workspace">
            <div className="app-container role-stack">
              <div className="role-filter-bar">
                <DropdownSelect
                  label="Report status"
                  options={REPORT_STATUS_OPTIONS}
                  value={statusFilter}
                  onChange={(val) => {
                    setUpdating(true);
                    setStatusFilter(val as ReportStatus);
                    setPage(1);
                  }}
                  fieldClassName="role-filter-field-sm"
                />
                <DropdownSelect
                  label="Content type"
                  options={CONTENT_TYPE_OPTIONS}
                  value={typeFilter}
                  onChange={(val) => {
                    setUpdating(true);
                    setTypeFilter(val);
                    setPage(1);
                  }}
                  fieldClassName="role-filter-field-sm"
                />
                {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleResetFilters}
                  >
                    Reset
                  </Button>
                )}
              </div>

              {reportsContent}

              <section className="role-panel-recessed">
                <div className="role-panel-head">
                  <div>
                    <h2 className="role-panel-title">
                      Direct Content Moderation
                    </h2>
                    <p className="role-panel-desc">
                      Hide or permanently delete a specific post, comment,
                      review, or itinerary by ID. Dependent records are cleaned
                      up and the action is written to the audit log.
                    </p>
                  </div>
                </div>
                <form
                  className="role-form-stack"
                  noValidate
                  onSubmit={(event) => void handleOpenDirectModeration(event)}
                >
                  <div className="role-form-grid-3 items-start">
                    <SegmentedControl
                      name="direct-moderation-action"
                      label="Action"
                      value={directAction}
                      onChange={(val) =>
                        setDirectAction(val as "hide" | "delete")
                      }
                      options={[
                        { value: "hide", label: "Hide", disabled: previewing },
                        {
                          value: "delete",
                          label: "Delete",
                          disabled: previewing,
                        },
                      ]}
                    />
                    <DropdownSelect
                      label="Content type"
                      value={directType}
                      options={CONTENT_TYPE_OPTIONS.slice(1)}
                      disabled={previewing}
                      onChange={(val) =>
                        setDirectType(val as ModeratedContentType)
                      }
                    />
                    <Input
                      label="Content ID"
                      placeholder="24-character content ID"
                      value={directId}
                      onChange={(e) => {
                        setDirectId(e.target.value);
                        if (directIdError) {
                          setDirectIdError(undefined);
                        }
                      }}
                      error={directIdError}
                      disabled={previewing}
                      disableNativeValidation
                    />
                  </div>
                  <div>
                    <Button
                      type="submit"
                      variant="secondary"
                      size="sm"
                      status={previewButtonStatus}
                      pendingLabel="Looking up content…"
                    >
                      Preview content
                    </Button>
                  </div>
                </form>
              </section>
            </div>
          </div>

          <ConfirmActionDialog
            open={Boolean(resolveTarget)}
            onOpenChange={(open) => {
              if (!open) {
                setResolveTarget(null);
              }
            }}
            label="Resolve Report"
            title={resolveDialogTitle}
            description={resolveDialogDescription}
            confirmLabel={resolveConfirmLabel}
            destructive={resolveTarget?.action === "delete"}
            showReasonField
            reasonLabel="Resolution note (optional)"
            onConfirm={handleConfirmResolve}
          />

          <ConfirmActionDialog
            open={Boolean(directTarget)}
            onOpenChange={(open) => {
              if (!open) {
                setDirectTarget(null);
              }
            }}
            label={directDialogLabel}
            title={directDialogTitle}
            description={
              directTarget && (
                <>
                  <dl className="role-preview-dl grid gap-2 break-words">
                    <div>
                      <dt>Content</dt>
                      <dd>{directTarget.preview.summary ?? "No text"}</dd>
                    </div>
                    <div>
                      <dt>Author</dt>
                      <dd>
                        {directTarget.preview.author?.fullName ?? "Unavailable"}
                      </dd>
                    </div>
                    <div>
                      <dt>Moderation status</dt>
                      <dd>{moderationStatusLabel}</dd>
                    </div>
                    <div>
                      <dt>Content ID</dt>
                      <dd className="code-mono">{directTarget.id}</dd>
                    </div>
                  </dl>
                  <p className="m-0 mt-4">{directDialogActionNote}</p>
                </>
              )
            }
            confirmLabel={directDialogConfirmLabel}
            destructive={directTarget?.action === "delete"}
            showReasonField
            reasonLabel="Audit reason (optional)"
            onConfirm={handleConfirmDirectModeration}
          />
        </div>
      )}
    </AuthenticatedShell>
  );
}
