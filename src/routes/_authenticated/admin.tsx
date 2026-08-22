import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import {
  useAdminAccess,
  useAdminOverview,
  useAdminAllData,
  useAdminUserData,
  useAdminErrorLogs,
  useRestrictUser,
  useAdminManageData,
  useAdminErrorActions,
  ADMIN_UIDS,
  type AdminUserRecord,
  type AdminSubjectItem,
  type AdminMaterialItem,
  type AdminDocumentItem,
  type ErrorLogItem,
} from "@/lib/admin";
import { logUserError } from "@/lib/errorLogger";
import { openSupabaseDiagnostics } from "@/lib/supabaseDiagnosticsEvents";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ShieldCheck,
  Users,
  BookOpen,
  Video,
  FileText,
  Search,
  CheckCircle2,
  XCircle,
  Lock,
  RefreshCw,
  ArrowLeft,
  SlidersHorizontal,
  UserCheck,
  UserX,
  Mail,
  HardDrive,
  Copy,
  Check,
  AlertTriangle,
  Bug,
  Trash2,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  Database,
  Eye,
  AlertCircle,
  Info,
  Clock,
  Code,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Admin Console — Atheneum Study Buddy" },
      {
        name: "description",
        content:
          "Administrative control center for managing user permissions, viewing system-wide data, and diagnosing user errors.",
      },
    ],
  }),
  component: AdminConsolePage,
});

type TabType = "users" | "data" | "errors" | "system";

function AdminConsolePage() {
  const navigate = useNavigate();
  const { data: access, isLoading: accessLoading } = useAdminAccess();
  const {
    data: overview,
    isLoading: overviewLoading,
    refetch: refetchOverview,
    isRefetching,
  } = useAdminOverview();
  const { data: allData, isLoading: dataLoading, refetch: refetchData } = useAdminAllData();
  const { data: errorLogs, isLoading: errorsLoading, refetch: refetchErrors } = useAdminErrorLogs();

  const restrictUser = useRestrictUser();
  const manageData = useAdminManageData();
  const { resolveError, removeError } = useAdminErrorActions();

  const [activeTab, setActiveTab] = useState<TabType>("users");

  // User management state
  const [userSearch, setUserSearch] = useState("");
  const [userStatusFilter, setUserStatusFilter] = useState<"all" | "permitted" | "restricted">(
    "all",
  );
  const [inspectUserId, setInspectUserId] = useState<string | null>(null);

  // Restrict dialog state
  const [restrictDialogOpen, setRestrictDialogOpen] = useState(false);
  const [targetUserToRestrict, setTargetUserToRestrict] = useState<AdminUserRecord | null>(null);
  const [restrictionReason, setRestrictionReason] = useState("Administrative policy review");

  // Platform Data manager state
  const [dataSearch, setDataSearch] = useState("");
  const [dataTypeFilter, setDataTypeFilter] = useState<"all" | "subject" | "material" | "document">(
    "all",
  );
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<{
    type: "subject" | "material" | "document";
    id: string;
    name: string;
  } | null>(null);

  // Errors state
  const [errorSearch, setErrorSearch] = useState("");
  const [errorSeverityFilter, setErrorSeverityFilter] = useState<
    "all" | "critical" | "error" | "warning" | "info"
  >("all");
  const [errorStatusFilter, setErrorStatusFilter] = useState<
    "all" | "unresolved" | "investigating" | "resolved"
  >("all");
  const [expandedErrorId, setExpandedErrorId] = useState<string | null>(null);

  // Copy state
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const handleCopy = (text: string, label = "ID") => {
    void navigator.clipboard.writeText(text);
    setCopiedText(text);
    toast.success(`${label} copied to clipboard`);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const handleOpenRestrictDialog = (user: AdminUserRecord) => {
    setTargetUserToRestrict(user);
    setRestrictionReason(user.restricted_reason || "Violation of acceptable usage policy");
    setRestrictDialogOpen(true);
  };

  const handleConfirmRestriction = async () => {
    if (!targetUserToRestrict) return;
    try {
      await restrictUser.mutateAsync({
        targetUserId: targetUserToRestrict.id,
        isRestricted: true,
        reason: restrictionReason,
      });
      toast.success(
        `Account restricted: ${targetUserToRestrict.display_name || targetUserToRestrict.id}`,
      );
      setRestrictDialogOpen(false);
      setTargetUserToRestrict(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to restrict user");
    }
  };

  const handleLiftRestriction = async (user: AdminUserRecord) => {
    try {
      await restrictUser.mutateAsync({
        targetUserId: user.id,
        isRestricted: false,
      });
      toast.success(`Restriction lifted for ${user.display_name || user.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to lift restriction");
    }
  };

  const handleDeleteDataItem = async () => {
    if (!deleteConfirmItem) return;
    try {
      await manageData.mutateAsync({
        type: deleteConfirmItem.type,
        itemId: deleteConfirmItem.id,
      });
      toast.success(`Successfully purged ${deleteConfirmItem.type}: ${deleteConfirmItem.name}`);
      setDeleteConfirmItem(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete item");
    }
  };

  const handleTriggerTestError = async () => {
    try {
      const errId = await logUserError({
        message: "Diagnostic Test Error: Admin verified error logging pipeline",
        code: "TEST_DIAGNOSTIC_ERR",
        severity: "warning",
        componentOrUrl: "/admin",
      });
      toast.success(`Test error log generated (ID: ${errId})`);
      void refetchErrors();
    } catch (err) {
      toast.error("Failed to generate test error log");
    }
  };

  if (accessLoading) {
    return (
      <AppShell>
        <div className="flex flex-col items-center justify-center min-h-[50vh] text-center p-6">
          <RefreshCw className="h-8 w-8 text-primary animate-spin mb-4" />
          <h2 className="text-lg font-semibold">Verifying Administrator Clearance...</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Validating security credentials for UID {ADMIN_UIDS[0]}
          </p>
        </div>
      </AppShell>
    );
  }

  if (!access?.isAdmin) {
    return (
      <AppShell>
        <div className="flex flex-col items-center justify-center min-h-[55vh] text-center p-6 max-w-md mx-auto">
          <div className="h-14 w-14 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mb-4 border border-destructive/20 shadow-xs">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Restricted Administrator Console
          </h1>
          <p className="text-sm text-muted-foreground mt-2 mb-6">
            Access to this console is restricted exclusively to primary platform administrators
            (UID:{" "}
            <code className="font-mono text-xs text-foreground bg-muted px-1.5 py-0.5 rounded">
              {ADMIN_UIDS[0]}
            </code>
            ). Your account does not have clearance.
          </p>
          <Button asChild variant="outline" className="gap-2">
            <Link to="/dashboard">
              <ArrowLeft className="h-4 w-4" />
              Return to Studies
            </Link>
          </Button>
        </div>
      </AppShell>
    );
  }

  const stats = overview?.stats || {
    userCount: 0,
    subjectCount: 0,
    materialCount: 0,
    documentCount: 0,
    errorCount: 0,
  };

  const users = overview?.users || [];
  const errors = errorLogs || [];

  // Filter users
  const filteredUsers = users.filter((u) => {
    const term = userSearch.toLowerCase();
    const matchesSearch =
      !term ||
      (u.display_name && u.display_name.toLowerCase().includes(term)) ||
      (u.email && u.email.toLowerCase().includes(term)) ||
      u.id.toLowerCase().includes(term);

    if (!matchesSearch) return false;
    if (userStatusFilter === "permitted") return !u.is_restricted;
    if (userStatusFilter === "restricted") return u.is_restricted;
    return true;
  });

  // Filter platform data items
  const subjectsList = allData?.subjects || [];
  const materialsList = allData?.materials || [];
  const documentsList = allData?.documents || [];

  const combinedDataItems: Array<{
    id: string;
    type: "subject" | "material" | "document";
    title: string;
    userId: string;
    meta?: string;
    createdAt?: string;
    extra?: string;
  }> = [
    ...subjectsList.map((s) => ({
      id: s.id,
      type: "subject" as const,
      title: s.name,
      userId: s.user_id,
      meta: s.description || "Course Subject",
      createdAt: s.created_at,
      extra: s.color,
    })),
    ...materialsList.map((m) => ({
      id: m.id,
      type: "material" as const,
      title: m.title,
      userId: m.user_id,
      meta: `Kind: ${m.kind}${m.watched ? " (Watched)" : ""}`,
      createdAt: m.created_at,
      extra: m.url,
    })),
    ...documentsList.map((d) => ({
      id: d.id,
      type: "document" as const,
      title: d.name,
      userId: d.user_id,
      meta: d.file_type || "Document Vault File",
      createdAt: d.created_at,
      extra: d.size_bytes ? `${Math.round(d.size_bytes / 1024)} KB` : undefined,
    })),
  ];

  const filteredDataItems = combinedDataItems.filter((item) => {
    const term = dataSearch.toLowerCase();
    const matchesSearch =
      !term ||
      item.title.toLowerCase().includes(term) ||
      item.userId.toLowerCase().includes(term) ||
      (item.meta && item.meta.toLowerCase().includes(term));

    if (!matchesSearch) return false;
    if (dataTypeFilter !== "all" && item.type !== dataTypeFilter) return false;
    return true;
  });

  // Filter errors
  const filteredErrors = errors.filter((err) => {
    const term = errorSearch.toLowerCase();
    const matchesSearch =
      !term ||
      err.error_message.toLowerCase().includes(term) ||
      (err.user_id && err.user_id.toLowerCase().includes(term)) ||
      (err.user_email && err.user_email.toLowerCase().includes(term)) ||
      (err.component_or_url && err.component_or_url.toLowerCase().includes(term)) ||
      (err.error_code && err.error_code.toLowerCase().includes(term));

    if (!matchesSearch) return false;
    if (errorSeverityFilter !== "all" && err.severity !== errorSeverityFilter) return false;
    if (errorStatusFilter !== "all" && err.status !== errorStatusFilter) return false;
    return true;
  });

  const unresolvedErrorsCount = errors.filter((e) => e.status === "unresolved").length;
  const criticalErrorsCount = errors.filter((e) => e.severity === "critical").length;

  return (
    <AppShell>
      <div className="space-y-6 animate-lossless-reveal">
        {/* Header section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/70 pb-5">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0 shadow-2xs">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                  Admin Command Console
                </h1>
                <Badge
                  variant="outline"
                  className="text-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30 uppercase tracking-wider font-bold"
                >
                  Primary SuperAdmin
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Authorized for UID{" "}
                <code className="font-mono text-[11px] text-foreground font-semibold">
                  {ADMIN_UIDS[0]}
                </code>{" "}
                — User Restrictions, System Data Vault & Error Diagnostics
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={() => openSupabaseDiagnostics()}
              className="h-8 gap-1.5 text-xs border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
            >
              <Database className="h-3.5 w-3.5" />
              <span>Supabase Diagnostics</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void refetchOverview();
                void refetchData();
                void refetchErrors();
                toast.success("Synchronized platform data");
              }}
              disabled={isRefetching}
              className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`} />
              Sync All
            </Button>
            <Button asChild size="sm" variant="ghost" className="h-8 text-xs gap-1">
              <Link to="/dashboard">
                <ArrowLeft className="h-3.5 w-3.5" />
                Return to Studies
              </Link>
            </Button>
          </div>
        </div>

        {/* Metric Cards Grid */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 sm:gap-4">
          <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Total Scholars</span>
              <div className="h-7 w-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Users className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground font-mono">
                {stats.userCount}
              </span>
              <span className="text-[10px] text-muted-foreground">registered</span>
            </div>
          </div>

          <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">All Subjects</span>
              <div className="h-7 w-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <BookOpen className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground font-mono">
                {stats.subjectCount}
              </span>
              <span className="text-[10px] text-muted-foreground">courses</span>
            </div>
          </div>

          <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Study Materials</span>
              <div className="h-7 w-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Video className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground font-mono">
                {stats.materialCount}
              </span>
              <span className="text-[10px] text-muted-foreground">lectures/videos</span>
            </div>
          </div>

          <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Vault Documents</span>
              <div className="h-7 w-7 rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center">
                <FileText className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground font-mono">
                {stats.documentCount}
              </span>
              <span className="text-[10px] text-muted-foreground">uploaded files</span>
            </div>
          </div>

          <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs relative overflow-hidden col-span-2 md:col-span-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Active User Errors</span>
              <div className="h-7 w-7 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <Bug className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold tracking-tight text-rose-600 dark:text-rose-400 font-mono">
                {unresolvedErrorsCount}
              </span>
              <span className="text-[10px] text-muted-foreground">unresolved</span>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 border-b border-border/70 pb-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("users")}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
              activeTab === "users"
                ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Scholars & Restrictions ({users.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("data")}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
              activeTab === "data"
                ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            <span>Manage All User Data ({combinedDataItems.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("errors")}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
              activeTab === "errors"
                ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
            }`}
          >
            <Bug className="h-3.5 w-3.5" />
            <span>User Errors & Diagnostics ({errors.length})</span>
            {unresolvedErrorsCount > 0 && (
              <Badge variant="destructive" className="text-[9px] px-1 py-0 h-4">
                {unresolvedErrorsCount}
              </Badge>
            )}
          </button>
        </div>

        {/* TAB 1: USERS & RESTRICTIONS */}
        {activeTab === "users" && (
          <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-muted/20">
              <div>
                <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <Users className="h-4 w-4 text-primary" />
                  User Accounts, Restrictions & Vault Inspector
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Inspect scholar study vaults, manage permissions, or apply restrictions
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-64">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search UID, name, email..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    className="h-8 pl-8 text-xs bg-background"
                  />
                </div>

                <select
                  value={userStatusFilter}
                  onChange={(e) =>
                    setUserStatusFilter(e.target.value as "all" | "permitted" | "restricted")
                  }
                  className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:outline-hidden"
                >
                  <option value="all">All Statuses ({users.length})</option>
                  <option value="permitted">Active / Permitted</option>
                  <option value="restricted">Restricted</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 text-muted-foreground border-b border-border/60 font-medium">
                  <tr>
                    <th className="px-4 py-3">Scholar</th>
                    <th className="px-4 py-3">User ID (UID)</th>
                    <th className="px-4 py-3 text-center">Subjects</th>
                    <th className="px-4 py-3 text-center">Materials</th>
                    <th className="px-4 py-3 text-center">Documents</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {overviewLoading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                        <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-primary" />
                        Loading scholar accounts...
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                        No scholars found matching your filter criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((user) => {
                      const isPrimaryAdmin = ADMIN_UIDS.includes(user.id);
                      const isRestricted = Boolean(user.is_restricted);

                      return (
                        <tr key={user.id} className="hover:bg-muted/30 transition-colors">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <div className="h-7 w-7 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-xs shrink-0">
                                {(user.display_name || user.email || "S")[0].toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-foreground truncate flex items-center gap-1.5">
                                  {user.display_name || "Scholar"}
                                  {isPrimaryAdmin && (
                                    <Badge
                                      variant="outline"
                                      className="text-[9px] px-1 py-0 bg-amber-500/10 text-amber-600 border-amber-500/30"
                                    >
                                      Admin
                                    </Badge>
                                  )}
                                </div>
                                {user.email && (
                                  <div className="text-[11px] text-muted-foreground truncate flex items-center gap-1">
                                    <Mail className="h-2.5 w-2.5" />
                                    {user.email}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground">
                            <div className="flex items-center gap-1">
                              <span className="truncate max-w-[130px]" title={user.id}>
                                {user.id}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopy(user.id, "User ID")}
                                className="text-muted-foreground hover:text-foreground p-0.5 rounded transition-colors"
                                title="Copy UID"
                              >
                                {copiedText === user.id ? (
                                  <Check className="h-3 w-3 text-emerald-500" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          </td>

                          <td className="px-4 py-3 text-center font-mono font-medium">
                            {user.subjects_count}
                          </td>

                          <td className="px-4 py-3 text-center font-mono font-medium">
                            {user.materials_count}
                          </td>

                          <td className="px-4 py-3 text-center font-mono font-medium">
                            {user.documents_count}
                          </td>

                          <td className="px-4 py-3">
                            {isRestricted ? (
                              <div>
                                <Badge
                                  variant="outline"
                                  className="gap-1 border-rose-500/30 text-rose-600 dark:text-rose-400 bg-rose-500/10 text-[10px]"
                                >
                                  <XCircle className="h-3 w-3" /> Restricted
                                </Badge>
                                {user.restricted_reason && (
                                  <div
                                    className="text-[10px] text-muted-foreground truncate max-w-[120px] mt-0.5"
                                    title={user.restricted_reason}
                                  >
                                    {user.restricted_reason}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <Badge
                                variant="outline"
                                className="gap-1 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 text-[10px]"
                              >
                                <CheckCircle2 className="h-3 w-3" /> Permitted
                              </Badge>
                            )}
                          </td>

                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setInspectUserId(user.id)}
                                className="h-7 text-xs gap-1 px-2 text-muted-foreground hover:text-foreground"
                                title="Inspect user subjects & materials"
                              >
                                <Eye className="h-3 w-3" />
                                <span>Inspect</span>
                              </Button>

                              {!isPrimaryAdmin &&
                                (isRestricted ? (
                                  <Button
                                    variant="default"
                                    size="sm"
                                    onClick={() => void handleLiftRestriction(user)}
                                    disabled={restrictUser.isPending}
                                    className="h-7 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                                  >
                                    <UserCheck className="h-3 w-3" />
                                    <span>Lift Restriction</span>
                                  </Button>
                                ) : (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleOpenRestrictDialog(user)}
                                    disabled={restrictUser.isPending}
                                    className="h-7 text-xs gap-1 border-rose-500/30 text-rose-600 hover:bg-rose-500/10"
                                  >
                                    <UserX className="h-3 w-3" />
                                    <span>Restrict</span>
                                  </Button>
                                ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: PLATFORM DATA VAULT MANAGER (ALL USERS' DATA) */}
        {activeTab === "data" && (
          <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-muted/20">
              <div>
                <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <Database className="h-4 w-4 text-primary" />
                  Platform Data Vault Management
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Inspect and manage all courses, study materials, and vault documents across all
                  users
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-64">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search title, owner UID, meta..."
                    value={dataSearch}
                    onChange={(e) => setDataSearch(e.target.value)}
                    className="h-8 pl-8 text-xs bg-background"
                  />
                </div>

                <select
                  value={dataTypeFilter}
                  onChange={(e) =>
                    setDataTypeFilter(e.target.value as "all" | "subject" | "material" | "document")
                  }
                  className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:outline-hidden"
                >
                  <option value="all">All Content Types ({combinedDataItems.length})</option>
                  <option value="subject">Subjects ({subjectsList.length})</option>
                  <option value="material">Study Materials ({materialsList.length})</option>
                  <option value="document">Documents ({documentsList.length})</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 text-muted-foreground border-b border-border/60 font-medium">
                  <tr>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Title / Name</th>
                    <th className="px-4 py-3">Owner UID</th>
                    <th className="px-4 py-3">Details / Extra</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {dataLoading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                        <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-primary" />
                        Fetching platform content items...
                      </td>
                    </tr>
                  ) : filteredDataItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                        No content items found matching search criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredDataItems.map((item) => {
                      const typeBadge =
                        item.type === "subject" ? (
                          <Badge
                            variant="outline"
                            className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 gap-1 text-[10px]"
                          >
                            <BookOpen className="h-2.5 w-2.5" /> Subject
                          </Badge>
                        ) : item.type === "material" ? (
                          <Badge
                            variant="outline"
                            className="bg-indigo-500/10 text-indigo-600 border-indigo-500/30 gap-1 text-[10px]"
                          >
                            <Video className="h-2.5 w-2.5" /> Material
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="bg-violet-500/10 text-violet-600 border-violet-500/30 gap-1 text-[10px]"
                          >
                            <FileText className="h-2.5 w-2.5" /> Document
                          </Badge>
                        );

                      return (
                        <tr
                          key={`${item.type}-${item.id}`}
                          className="hover:bg-muted/30 transition-colors"
                        >
                          <td className="px-4 py-3">{typeBadge}</td>

                          <td className="px-4 py-3">
                            <div
                              className="font-semibold text-foreground max-w-xs truncate"
                              title={item.title}
                            >
                              {item.title}
                            </div>
                            {item.meta && (
                              <div
                                className="text-[11px] text-muted-foreground truncate max-w-xs"
                                title={item.meta}
                              >
                                {item.meta}
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground">
                            <div className="flex items-center gap-1">
                              <span className="truncate max-w-[120px]" title={item.userId}>
                                {item.userId}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopy(item.userId, "Owner UID")}
                                className="text-muted-foreground hover:text-foreground p-0.5 rounded transition-colors"
                              >
                                {copiedText === item.userId ? (
                                  <Check className="h-3 w-3 text-emerald-500" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          </td>

                          <td className="px-4 py-3 text-muted-foreground text-[11px]">
                            {item.extra ? (
                              <span
                                className="truncate max-w-[200px] block font-mono"
                                title={item.extra}
                              >
                                {item.extra}
                              </span>
                            ) : (
                              <span className="text-muted-foreground/60">—</span>
                            )}
                          </td>

                          <td className="px-4 py-3 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                setDeleteConfirmItem({
                                  type: item.type,
                                  id: item.id,
                                  name: item.title,
                                })
                              }
                              className="h-7 text-xs text-destructive hover:bg-destructive/10 px-2"
                              title="Delete this item"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline ml-1">Delete</span>
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: USER ERRORS & DIAGNOSTICS HUB */}
        {activeTab === "errors" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-muted/20">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                      <Bug className="h-4 w-4 text-rose-500" />
                      Platform Diagnostics & Errors Faced by Users
                    </h2>
                    {unresolvedErrorsCount > 0 && (
                      <Badge variant="destructive" className="text-[10px]">
                        {unresolvedErrorsCount} Unresolved
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Real-time error stream tracking client exceptions, Firestore permission blocks,
                    and runtime failures
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleTriggerTestError()}
                    className="h-8 text-xs gap-1 border-dashed"
                  >
                    <Sparkles className="h-3 w-3 text-amber-500" />
                    Test Logger
                  </Button>

                  <div className="relative flex-1 sm:w-56">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Search errors, user UID, URL..."
                      value={errorSearch}
                      onChange={(e) => setErrorSearch(e.target.value)}
                      className="h-8 pl-8 text-xs bg-background"
                    />
                  </div>

                  <select
                    value={errorSeverityFilter}
                    onChange={(e) =>
                      setErrorSeverityFilter(
                        e.target.value as "all" | "critical" | "error" | "warning" | "info",
                      )
                    }
                    className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:outline-hidden"
                  >
                    <option value="all">All Severities</option>
                    <option value="critical">Critical</option>
                    <option value="error">Error</option>
                    <option value="warning">Warning</option>
                    <option value="info">Info</option>
                  </select>

                  <select
                    value={errorStatusFilter}
                    onChange={(e) =>
                      setErrorStatusFilter(
                        e.target.value as "all" | "unresolved" | "investigating" | "resolved",
                      )
                    }
                    className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:outline-hidden"
                  >
                    <option value="all">All Statuses ({errors.length})</option>
                    <option value="unresolved">Unresolved ({unresolvedErrorsCount})</option>
                    <option value="investigating">Investigating</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
              </div>

              <div className="divide-y divide-border/40">
                {errorsLoading ? (
                  <div className="p-10 text-center text-muted-foreground">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-primary" />
                    Loading user error telemetry...
                  </div>
                ) : filteredErrors.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground">
                    <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto mb-2 opacity-80" />
                    <p className="font-semibold text-foreground text-sm">No Error Logs Found</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Platform runtime is healthy or no logs match the current search filters.
                    </p>
                  </div>
                ) : (
                  filteredErrors.map((errItem) => {
                    const isExpanded = expandedErrorId === errItem.id;
                    const severityBadge =
                      errItem.severity === "critical" ? (
                        <Badge variant="destructive" className="text-[10px] uppercase font-bold">
                          Critical
                        </Badge>
                      ) : errItem.severity === "error" ? (
                        <Badge
                          variant="outline"
                          className="bg-rose-500/10 text-rose-600 border-rose-500/30 text-[10px]"
                        >
                          Error
                        </Badge>
                      ) : errItem.severity === "warning" ? (
                        <Badge
                          variant="outline"
                          className="bg-amber-500/10 text-amber-600 border-amber-500/30 text-[10px]"
                        >
                          Warning
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="bg-blue-500/10 text-blue-600 border-blue-500/30 text-[10px]"
                        >
                          Info
                        </Badge>
                      );

                    return (
                      <div key={errItem.id} className="p-4 hover:bg-muted/20 transition-colors">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              {severityBadge}

                              {errItem.status === "resolved" ? (
                                <Badge
                                  variant="outline"
                                  className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-[10px]"
                                >
                                  <CheckCircle2 className="h-2.5 w-2.5 mr-1" /> Resolved
                                </Badge>
                              ) : errItem.status === "investigating" ? (
                                <Badge
                                  variant="outline"
                                  className="bg-sky-500/10 text-sky-600 border-sky-500/30 text-[10px]"
                                >
                                  <Clock className="h-2.5 w-2.5 mr-1" /> Investigating
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="bg-rose-500/10 text-rose-600 border-rose-500/30 text-[10px]"
                                >
                                  <AlertCircle className="h-2.5 w-2.5 mr-1" /> Unresolved
                                </Badge>
                              )}

                              {errItem.error_code && (
                                <span className="font-mono text-[10px] bg-muted px-1.5 py-0.5 rounded text-muted-foreground border border-border/50">
                                  {errItem.error_code}
                                </span>
                              )}

                              <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {new Date(errItem.created_at).toLocaleString()}
                              </span>
                            </div>

                            <p className="font-mono text-xs font-semibold text-foreground break-all">
                              {errItem.error_message}
                            </p>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                              {errItem.user_id && (
                                <div className="flex items-center gap-1">
                                  <span className="font-medium">User:</span>
                                  <span className="font-mono text-[10px]">{errItem.user_id}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(errItem.user_id || "", "User ID")}
                                    className="p-0.5 text-muted-foreground hover:text-foreground"
                                  >
                                    <Copy className="h-2.5 w-2.5" />
                                  </button>
                                </div>
                              )}

                              {errItem.user_email && (
                                <div className="flex items-center gap-1">
                                  <Mail className="h-2.5 w-2.5" />
                                  <span>{errItem.user_email}</span>
                                </div>
                              )}

                              {errItem.component_or_url && (
                                <div className="flex items-center gap-1 font-mono text-[10px] bg-muted/60 px-1 rounded">
                                  <span>Path: {errItem.component_or_url}</span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 self-end sm:self-start shrink-0">
                            {errItem.error_stack && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setExpandedErrorId(isExpanded ? null : errItem.id)}
                                className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground"
                              >
                                <Code className="h-3 w-3" />
                                <span>{isExpanded ? "Hide Trace" : "Stack Trace"}</span>
                                {isExpanded ? (
                                  <ChevronDown className="h-3 w-3" />
                                ) : (
                                  <ChevronRight className="h-3 w-3" />
                                )}
                              </Button>
                            )}

                            {errItem.status !== "resolved" ? (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  void resolveError.mutateAsync({
                                    errorId: errItem.id,
                                    status: "resolved",
                                  })
                                }
                                className="h-7 text-xs gap-1 border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/10"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Resolve</span>
                              </Button>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  void resolveError.mutateAsync({
                                    errorId: errItem.id,
                                    status: "unresolved",
                                  })
                                }
                                className="h-7 text-xs text-muted-foreground hover:text-foreground"
                              >
                                <span>Reopen</span>
                              </Button>
                            )}

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void removeError.mutateAsync(errItem.id)}
                              className="h-7 text-xs text-destructive hover:bg-destructive/10 px-2"
                              title="Delete log"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>

                        {/* Stack Trace Collapsible */}
                        {isExpanded && errItem.error_stack && (
                          <div className="mt-3 p-3 rounded-lg bg-black/90 border border-border/80 font-mono text-[11px] text-emerald-400 overflow-x-auto space-y-2">
                            <div className="flex items-center justify-between border-b border-white/10 pb-1 text-muted-foreground text-[10px]">
                              <span>RAW STACK TRACE</span>
                              <button
                                type="button"
                                onClick={() => handleCopy(errItem.error_stack || "", "Stack Trace")}
                                className="inline-flex items-center gap-1 hover:text-foreground text-[10px]"
                              >
                                <Copy className="h-2.5 w-2.5" />
                                Copy Trace
                              </button>
                            </div>
                            <pre className="whitespace-pre-wrap break-all leading-relaxed">
                              {errItem.error_stack}
                            </pre>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Restrict User Modal Dialog */}
      <Dialog open={restrictDialogOpen} onOpenChange={setRestrictDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <UserX className="h-5 w-5" />
              Restrict User Account
            </DialogTitle>
            <DialogDescription>
              Restricting{" "}
              <span className="font-semibold text-foreground">
                {targetUserToRestrict?.display_name || targetUserToRestrict?.id}
              </span>{" "}
              will block destructive operations and mark their profile as restricted across the
              platform.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <label className="text-xs font-medium text-foreground">Reason for restriction:</label>
            <Input
              value={restrictionReason}
              onChange={(e) => setRestrictionReason(e.target.value)}
              placeholder="e.g. Excessive spam, automated scraping, inappropriate content"
              className="text-xs"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {[
                "Abnormal API / spam usage",
                "Administrative hold & investigation",
                "Policy violation: Inappropriate content",
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRestrictionReason(preset)}
                  className="text-[10px] bg-muted hover:bg-muted/80 px-2 py-1 rounded border border-border/60 text-muted-foreground"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setRestrictDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => void handleConfirmRestriction()}
              disabled={restrictUser.isPending}
            >
              {restrictUser.isPending ? "Applying..." : "Confirm Restriction"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Item Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteConfirmItem)}
        onOpenChange={(open) => !open && setDeleteConfirmItem(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" />
              Purge {deleteConfirmItem?.type.toUpperCase()}
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently delete{" "}
              <span className="font-semibold text-foreground">{deleteConfirmItem?.name}</span>? This
              operation cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setDeleteConfirmItem(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => void handleDeleteDataItem()}
              disabled={manageData.isPending}
            >
              {manageData.isPending ? "Purging..." : "Purge Data"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* User Vault Drilldown Inspector Modal */}
      <UserVaultInspectorModal userId={inspectUserId} onClose={() => setInspectUserId(null)} />
    </AppShell>
  );
}

/**
 * Drilldown inspector modal for viewing specific scholar's vault and managing their data
 */
function UserVaultInspectorModal({
  userId,
  onClose,
}: {
  userId: string | null;
  onClose: () => void;
}) {
  const { data, isLoading } = useAdminUserData(userId);
  const manageData = useAdminManageData();

  if (!userId) return null;

  const subjects = data?.subjects || [];
  const materials = data?.materials || [];
  const documents = data?.documents || [];
  const errorLogs = data?.errorLogs || [];

  return (
    <Dialog open={Boolean(userId)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground">
            <Eye className="h-5 w-5 text-primary" />
            Scholar Vault Inspector
          </DialogTitle>
          <DialogDescription>
            Drilldown view for UID{" "}
            <code className="font-mono text-xs text-foreground bg-muted px-1.5 py-0.5 rounded">
              {userId}
            </code>
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="py-12 text-center text-muted-foreground">
            <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-primary" />
            Querying scholar data & error history...
          </div>
        ) : (
          <div className="space-y-6 py-2">
            {/* Quick Metrics */}
            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              <div className="p-2.5 rounded-lg border bg-muted/20">
                <div className="font-bold text-base font-mono">{subjects.length}</div>
                <div className="text-[10px] text-muted-foreground">Subjects</div>
              </div>
              <div className="p-2.5 rounded-lg border bg-muted/20">
                <div className="font-bold text-base font-mono">{materials.length}</div>
                <div className="text-[10px] text-muted-foreground">Materials</div>
              </div>
              <div className="p-2.5 rounded-lg border bg-muted/20">
                <div className="font-bold text-base font-mono">{documents.length}</div>
                <div className="text-[10px] text-muted-foreground">Documents</div>
              </div>
              <div className="p-2.5 rounded-lg border bg-muted/20">
                <div className="font-bold text-base font-mono text-rose-500">
                  {errorLogs.length}
                </div>
                <div className="text-[10px] text-muted-foreground">Errors Logged</div>
              </div>
            </div>

            {/* Subjects List */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5 text-emerald-500" />
                Subjects ({subjects.length})
              </h4>
              {subjects.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">No subjects created.</p>
              ) : (
                <div className="divide-y divide-border/40 rounded-lg border bg-card/60">
                  {subjects.map((sub) => (
                    <div
                      key={sub.id}
                      className="p-2.5 flex items-center justify-between text-xs gap-2"
                    >
                      <div>
                        <div className="font-semibold text-foreground">{sub.name}</div>
                        {sub.description && (
                          <div className="text-[11px] text-muted-foreground truncate max-w-sm">
                            {sub.description}
                          </div>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          await manageData.mutateAsync({ type: "subject", itemId: sub.id });
                          toast.success("Subject deleted");
                        }}
                        className="h-6 text-[10px] text-destructive hover:bg-destructive/10 px-1.5"
                      >
                        <Trash2 className="h-3 w-3 mr-1" /> Delete
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Materials List */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Video className="h-3.5 w-3.5 text-indigo-500" />
                Study Materials ({materials.length})
              </h4>
              {materials.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">No study materials recorded.</p>
              ) : (
                <div className="divide-y divide-border/40 rounded-lg border bg-card/60 max-h-48 overflow-y-auto">
                  {materials.map((mat) => (
                    <div
                      key={mat.id}
                      className="p-2.5 flex items-center justify-between text-xs gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground truncate">{mat.title}</div>
                        <div className="text-[10px] text-muted-foreground">Kind: {mat.kind}</div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          await manageData.mutateAsync({ type: "material", itemId: mat.id });
                          toast.success("Material deleted");
                        }}
                        className="h-6 text-[10px] text-destructive hover:bg-destructive/10 px-1.5 shrink-0"
                      >
                        <Trash2 className="h-3 w-3 mr-1" /> Delete
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* User Error Logs */}
            {errorLogs.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5 text-rose-500">
                  <Bug className="h-3.5 w-3.5" />
                  Errors Faced by This User ({errorLogs.length})
                </h4>
                <div className="divide-y divide-border/40 rounded-lg border bg-rose-500/5 max-h-48 overflow-y-auto">
                  {errorLogs.map((err) => (
                    <div key={err.id} className="p-2.5 space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <Badge
                          variant="outline"
                          className="text-[9px] uppercase border-rose-500/30 text-rose-600"
                        >
                          {err.severity}
                        </Badge>
                        <span className="text-[10px] text-muted-foreground">
                          {new Date(err.created_at).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-foreground break-all">
                        {err.error_message}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose}>
            Close Inspector
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
