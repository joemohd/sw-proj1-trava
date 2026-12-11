"use client";

import "@/styles/role-workspace.css";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Button,
  EmptyState,
  Input,
  Pagination,
  SkeletonBlock,
  Tag,
  useToast,
} from "@/components/ui";
import {
  ApiError,
  deleteAdminContent,
  listAdminReports,
  previewAdminContent,
  type AdminContentPreview,
  resolveAdminReport,
  type AdminReportEntry,
  type ModeratedContentType,
  type ReportResolution,
  type ReportStatus,
} from "@/lib/api";
import { formatShortDate } from "@/lib/format";
import {
  ConfirmActionDialog,
  DropdownSelect,
  ErrorPanel,
  RolePageHeader,
  StatusBadge,
} from "../shared";

const REPORT_STATUS_OPTIONS = [
  { value: "open", label: "Open reports" },
  { value: "resolved", label: "Resolved" },
  { value: "dismissed", label: "Dismissed" },
];

const CONTENT_TYPE_OPTIONS = [
  { value: "", label: "All content types" },
  { value: "post", label: "Blog Post" },
  { value: "comment", label: "Comment" },
  { value: "review", label: "Hotel Review" },
  { value: "itinerary", label: "Itinerary" },
];

/**
 * Administrator Content Moderation Queue & Direct Removal Tool (GEN-09, GEN-10).
 */
export function AdminModerationView() {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<ReportStatus>("open");
  const [typeFilter, setTypeFilter] = useState<string>("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reports, setReports] = useState<AdminReportEntry[]>([]);
  const [total, setTotal] = useState(0);

  // Resolve report confirmation dialog
  const [resolveTarget, setResolveTarget] = useState<{
    report: AdminReportEntry;
    action: ReportResolution;
  } | null>(null);

  // Direct content deletion tool (GEN-10)
  const [directType, setDirectType] = useState<ModeratedContentType>("post");
  const [directId, setDirectId] = useState("");
  const [directIdError, setDirectIdError] = useState<string | undefined>(
    undefined,
  );
  const [previewing, setPreviewing] = useState(false);
  const [directTarget, setDirectTarget] = useState<{
    type: ModeratedContentType;
    id: string;
    preview: AdminContentPreview;
  } | null>(null);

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
        if (signal?.aborted) return;
        setReports(res.items);
        setTotal(res.total);
        setError(null);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Could not load content reports.",
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [page, statusFilter, typeFilter],
  );

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadReports(controller.signal));
    return () => controller.abort();
  }, [loadReports]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadReports();
  };

  const handleConfirmResolve = async (note: string) => {
    if (!resolveTarget) return;
    await resolveAdminReport(
      resolveTarget.report.id,
      resolveTarget.action,
      note || undefined,
    );
    const label =
      resolveTarget.action === "dismiss"
        ? "Report dismissed."
        : resolveTarget.action === "hide"
          ? "Content hidden (visible only to author and admins)."
          : "Content permanently deleted and report resolved.";
    toast(label);
    void loadReports();
  };

  const handleOpenDirectDelete = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = directId.trim();
    if (!/^[a-fA-F0-9]{24}$/.test(trimmed)) {
      setDirectIdError("Enter a valid 24-character MongoDB ObjectId.");
      return;
    }
    setDirectIdError(undefined);
    if (previewing) return;
    const id = directId.trim();
    setPreviewing(true);
    try {
      const preview = await previewAdminContent(directType, id);
      setDirectTarget({ type: directType, id, preview });
    } catch (error) {
      setDirectIdError(error instanceof ApiError ? error.message : "Couldn’t load this item. Try again.");
    } finally {
      setPreviewing(false);
    }
  };

  const handleConfirmDirectDelete = async (reason: string) => {
    if (!directTarget) return;
    const res = await deleteAdminContent(directTarget.type, directTarget.id, reason || undefined);
    toast(res.message || "Content permanently deleted.");
    setDirectId("");
    void loadReports();
  };

  return (
    <AuthenticatedShell allowedRoles={["admin"]} mainLabel="Content moderation">
      {() => (
        <div className="role-shell">
          <RolePageHeader
            kicker="Administration · Moderation"
            title="Content Moderation"
            subtitle="Review user-submitted reports on posts, comments, hotel reviews, and itineraries, or remove violating content directly."
          />

          <div className="role-workspace">
            <div className="app-container role-stack">
              <div className="role-filter-bar">
                <DropdownSelect
                  label="Report status"
                  options={REPORT_STATUS_OPTIONS}
                  value={statusFilter}
                  onChange={(val) => {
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
                    setTypeFilter(val);
                    setPage(1);
                  }}
                  fieldClassName="role-filter-field-sm"
                />
              </div>

              {loading ? (
                <SkeletonBlock className="role-skeleton-md" />
              ) : error ? (
                <ErrorPanel message={error} onRetry={handleRetry} />
              ) : reports.length === 0 ? (
                <EmptyState
                  title={`No ${statusFilter} reports`}
                  description="There are no reports matching the selected status and content type."
                />
              ) : (
                <div className="role-stack">
                  {reports.map((report) => (
                    <article key={report.id} className="role-panel">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Tag>{report.targetType}</Tag>
                            <StatusBadge status={report.status} />
                            {report.target.isHidden && <Tag>Hidden</Tag>}
                            <span className="code-mono text-text-muted">
                              #{report.targetId.slice(-8)}
                            </span>
                          </div>
                          <p className="m-0 mt-2 text-sm font-medium text-text-primary">
                            {report.target.exists
                              ? report.target.summary || "No text preview available"
                              : "Target content has already been deleted"}
                          </p>
                          <p className="m-0 mt-1 text-sm text-text-secondary">
                            <strong>Reason:</strong> {report.reason}
                          </p>
                          <p className="m-0 mt-1 text-xs text-text-muted">
                            Reported by{" "}
                            {report.reporter
                              ? `${report.reporter.fullName} (${report.reporter.email})`
                              : report.reporterId}{" "}
                            on {formatShortDate(report.createdAt)}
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
                  ))}

                  <Pagination
                    page={page}
                    totalItems={total}
                    onPageChange={setPage}
                    ariaLabel="Moderation reports pagination"
                  />
                </div>
              )}

              {/* Direct Content Deletion Tool (GEN-10) */}
              <section className="role-panel-recessed">
                <div className="role-panel-head">
                  <div>
                    <h2 className="role-panel-title">
                      Direct Content Removal
                    </h2>
                    <p className="role-panel-desc">
                      Permanently remove a specific post, comment, review, or
                      itinerary by ID. Dependent records are cleaned up and the
                      action is written to the audit log.
                    </p>
                  </div>
                </div>
                <form
                  className="role-form-grid-3 items-end"
                  noValidate
                  onSubmit={(event) => void handleOpenDirectDelete(event)}
                >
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
                    placeholder="24-character ObjectId"
                    value={directId}
                    onChange={(e) => {
                      setDirectId(e.target.value);
                      if (directIdError) setDirectIdError(undefined);
                    }}
                    error={directIdError}
                    disabled={previewing}
                    disableNativeValidation
                  />
                  <div>
                    <Button
                      type="submit"
                      variant="secondary"
                      size="sm"
                      status={previewing ? "pending" : "idle"}
                      pendingLabel="Looking up content…"
                    >
                      Preview content
                    </Button>
                  </div>
                </form>
              </section>
            </div>
          </div>

          {/* Resolve Report Confirmation Dialog */}
          <ConfirmActionDialog
            open={Boolean(resolveTarget)}
            onOpenChange={(open) => {
              if (!open) setResolveTarget(null);
            }}
            label="Resolve Report"
            title={
              resolveTarget?.action === "dismiss"
                ? "Dismiss this report?"
                : resolveTarget?.action === "hide"
                  ? "Hide reported content?"
                  : "Permanently delete reported content?"
            }
            description={
              resolveTarget?.action === "dismiss"
                ? "The report will be marked dismissed and the content will remain publicly visible."
                : resolveTarget?.action === "hide"
                  ? "Hidden content will only remain visible to its author and administrators. This action is logged."
                  : "This permanently deletes the reported content item, resolves any open reports on it, and records the action in the audit log."
            }
            confirmLabel={
              resolveTarget?.action === "dismiss"
                ? "Dismiss report"
                : resolveTarget?.action === "hide"
                  ? "Hide content"
                  : "Delete permanently"
            }
            destructive={resolveTarget?.action === "delete"}
            showReasonField
            reasonLabel="Resolution note (optional)"
            onConfirm={handleConfirmResolve}
          />

          {/* Direct Delete Confirmation Dialog */}
          <ConfirmActionDialog
            open={Boolean(directTarget)}
            onOpenChange={(open) => { if (!open) setDirectTarget(null); }}
            label="Direct Deletion"
            title="Permanently delete this item?"
            description={directTarget && (
              <>
                <dl className="grid gap-2 break-words">
                  <div><dt>Content</dt><dd>{directTarget.preview.summary ?? "No text"}</dd></div>
                  <div><dt>Author</dt><dd>{directTarget.preview.author?.fullName ?? "Unavailable"}</dd></div>
                  <div><dt>Moderation status</dt><dd>{directTarget.preview.isHidden ? "Hidden" : "Not hidden"}</dd></div>
                  <div><dt>Content ID</dt><dd>{directTarget.id}</dd></div>
                </dl>
                <p className="mt-4">This resolves any open reports on the item. It cannot be undone.</p>
              </>
            )}
            confirmLabel="Delete permanently"
            destructive
            showReasonField
            reasonLabel="Audit reason (optional)"
            onConfirm={handleConfirmDirectDelete}
          />
        </div>
      )}
    </AuthenticatedShell>
  );
}
