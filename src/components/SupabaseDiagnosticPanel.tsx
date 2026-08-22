import { useState, useEffect, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  runSupabaseFullDiagnostics,
  generateDiagnosticMarkdown,
  type SupabaseFullDiagnosticReport,
  type DiagnosticStatus,
} from "@/lib/supabaseDiagnostics";
import {
  Database,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Key,
  Globe,
  Shield,
  Copy,
  Check,
  ExternalLink,
  Server,
  Layers,
  User,
  Activity,
  Terminal,
  FileText,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface SupabaseDiagnosticPanelProps {
  className?: string;
  onClose?: () => void;
}

export function SupabaseDiagnosticPanel({ className, onClose }: SupabaseDiagnosticPanelProps) {
  const [report, setReport] = useState<SupabaseFullDiagnosticReport | null>(null);
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<string>("overview");

  const runDiagnostics = () => {
    startTransition(async () => {
      try {
        const result = await runSupabaseFullDiagnostics();
        setReport(result);
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Diagnostic run encountered an error");
      }
    });
  };

  useEffect(() => {
    runDiagnostics();
  }, []);

  const handleCopyReport = () => {
    if (!report) return;
    const text = generateDiagnosticMarkdown(report);
    void navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success("Diagnostic report copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  const getStatusBadge = (status?: DiagnosticStatus) => {
    switch (status) {
      case "healthy":
        return (
          <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 gap-1.5 px-2.5 py-1 text-xs">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            <span>Database Linked & Operational</span>
          </Badge>
        );
      case "degraded":
        return (
          <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 gap-1.5 px-2.5 py-1 text-xs">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
            <span>Degraded Performance</span>
          </Badge>
        );
      case "placeholder":
        return (
          <Badge className="bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30 gap-1.5 px-2.5 py-1 text-xs">
            <Layers className="h-3.5 w-3.5 text-sky-500" />
            <span>Local Fallback Mode</span>
          </Badge>
        );
      case "disconnected":
        return (
          <Badge className="bg-destructive/15 text-destructive border-destructive/30 gap-1.5 px-2.5 py-1 text-xs">
            <XCircle className="h-3.5 w-3.5 text-destructive" />
            <span>Disconnected / Offline</span>
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="gap-1.5 px-2.5 py-1 text-xs">
            <RefreshCw className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
            <span>Running Diagnostics...</span>
          </Badge>
        );
    }
  };

  return (
    <div className={cn("flex flex-col h-full space-y-4", className)}>
      {/* Header controls & summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/70">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-md bg-primary/10 text-primary">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold font-serif tracking-tight text-foreground">
                Supabase Instance Connectivity Diagnostics
              </h2>
              <p className="text-xs text-muted-foreground">
                Live endpoint reachability, authentication latency, and table accessibility probes
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={runDiagnostics}
            disabled={isPending}
            className="h-8 gap-1.5 text-xs font-medium border-border/80 hover:bg-muted"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", { "animate-spin": isPending })} />
            <span>{isPending ? "Probing..." : "Re-test"}</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleCopyReport}
            disabled={!report}
            className="h-8 gap-1.5 text-xs font-medium border-border/80 hover:bg-muted"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copied ? "Copied" : "Copy Report"}</span>
          </Button>
        </div>
      </div>

      {/* Main Status Headline Card */}
      {report && (
        <div
          className={cn("p-4 rounded-xl border transition-all", {
            "bg-emerald-500/10 border-emerald-500/30": report.overallStatus === "healthy",
            "bg-amber-500/10 border-amber-500/30": report.overallStatus === "degraded",
            "bg-sky-500/10 border-sky-500/30": report.overallStatus === "placeholder",
            "bg-destructive/10 border-destructive/30": report.overallStatus === "disconnected",
          })}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                {getStatusBadge(report.overallStatus)}
                <span className="font-semibold text-sm text-foreground">{report.headline}</span>
              </div>
              <p className="text-xs text-muted-foreground max-w-2xl">{report.summary}</p>
            </div>

            {/* Metrics Chips */}
            <div className="flex items-center gap-2 text-xs font-mono shrink-0">
              <div className="px-3 py-1.5 rounded-lg bg-background/80 border border-border/60 flex flex-col items-center">
                <span className="text-[10px] text-muted-foreground">LATENCY</span>
                <span className="font-bold text-foreground">
                  {report.averageLatencyMs > 0 ? `${report.averageLatencyMs} ms` : "N/A"}
                </span>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-background/80 border border-border/60 flex flex-col items-center">
                <span className="text-[10px] text-muted-foreground">TABLES</span>
                <span className="font-bold text-foreground">
                  {report.tables.filter((t) => t.status === "accessible").length}/
                  {report.tables.length}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tabs navigation */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full flex-1 flex flex-col">
        <TabsList className="grid grid-cols-4 w-full h-9 bg-muted/60 p-0.5 border border-border/60">
          <TabsTrigger
            value="overview"
            className="text-xs gap-1.5 data-[state=active]:bg-background"
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Checks</span>
          </TabsTrigger>
          <TabsTrigger value="tables" className="text-xs gap-1.5 data-[state=active]:bg-background">
            <Database className="h-3.5 w-3.5" />
            <span>Tables ({report?.tables.length || 6})</span>
          </TabsTrigger>
          <TabsTrigger value="auth" className="text-xs gap-1.5 data-[state=active]:bg-background">
            <Shield className="h-3.5 w-3.5" />
            <span>Auth & Scope</span>
          </TabsTrigger>
          <TabsTrigger value="config" className="text-xs gap-1.5 data-[state=active]:bg-background">
            <Key className="h-3.5 w-3.5" />
            <span>Config & Env</span>
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Probes & Checks */}
        <TabsContent
          value="overview"
          className="space-y-3 pt-3 flex-1 overflow-y-auto max-h-[380px] pr-1"
        >
          {report?.checks.map((check) => (
            <div
              key={check.id}
              className="flex items-start justify-between gap-3 p-3 rounded-lg border bg-card/60 hover:bg-card transition-colors"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="mt-0.5 shrink-0">
                  {check.status === "success" && (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  )}
                  {check.status === "warning" && (
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                  )}
                  {check.status === "error" && <XCircle className="h-4 w-4 text-destructive" />}
                  {check.status === "pending" && (
                    <RefreshCw className="h-4 w-4 animate-spin text-muted-foreground" />
                  )}
                </div>
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-foreground">{check.name}</span>
                    <Badge variant="outline" className="text-[9px] px-1.5 py-0 uppercase font-mono">
                      {check.category}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{check.message}</p>
                </div>
              </div>

              {check.latencyMs !== undefined && check.latencyMs > 0 && (
                <div className="flex items-center gap-1 font-mono text-[11px] text-muted-foreground shrink-0 mt-0.5">
                  <Clock className="h-3 w-3" />
                  <span>{check.latencyMs}ms</span>
                </div>
              )}
            </div>
          ))}

          {/* Quick Troubleshooting Guide if degraded or placeholder */}
          {report?.config.isPlaceholderUrl && (
            <div className="p-3.5 rounded-lg border border-sky-500/30 bg-sky-500/5 text-xs space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-sky-700 dark:text-sky-300">
                <Layers className="h-4 w-4" />
                <span>Notice: Running on Safe Local Fallback</span>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                Atheneum is fully operational with isolated client state, local storage fallbacks,
                and automatic cache retention. To synchronize your notes, subjects, and study
                documents with a live cloud Supabase project, provide your{" "}
                <code className="font-mono bg-muted px-1 rounded">VITE_SUPABASE_URL</code> and{" "}
                <code className="font-mono bg-muted px-1 rounded">
                  VITE_SUPABASE_PUBLISHABLE_KEY
                </code>{" "}
                in Settings.
              </p>
            </div>
          )}
        </TabsContent>

        {/* Tab 2: Database Tables Explorer */}
        <TabsContent
          value="tables"
          className="space-y-3 pt-3 flex-1 overflow-y-auto max-h-[380px] pr-1"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {report?.tables.map((tbl) => (
              <div
                key={tbl.name}
                className="p-3 rounded-lg border bg-card/70 flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground">
                    <Database className="h-3.5 w-3.5 text-primary" />
                    <span>{tbl.name}</span>
                  </div>
                  {tbl.status === "accessible" && (
                    <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-[10px] px-1.5 py-0">
                      Accessible
                    </Badge>
                  )}
                  {tbl.status === "permission_denied" && (
                    <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 text-[10px] px-1.5 py-0">
                      RLS Protected
                    </Badge>
                  )}
                  {tbl.status === "missing_table" && (
                    <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                      Missing Table
                    </Badge>
                  )}
                  {tbl.status === "error" && (
                    <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                      Error
                    </Badge>
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/40">
                  <span>
                    {tbl.rowCount !== undefined
                      ? `${tbl.rowCount} records (visible)`
                      : "Head probe OK"}
                  </span>
                  <span className="font-mono">{tbl.latencyMs}ms</span>
                </div>

                {tbl.error && (
                  <p className="text-[10px] text-destructive bg-destructive/10 p-1.5 rounded font-mono">
                    {tbl.error}
                  </p>
                )}
              </div>
            ))}
          </div>
        </TabsContent>

        {/* Tab 3: Auth & Security Scope */}
        <TabsContent
          value="auth"
          className="space-y-3 pt-3 flex-1 overflow-y-auto max-h-[380px] pr-1"
        >
          <div className="space-y-2.5">
            <div className="p-3.5 rounded-lg border bg-card/70 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-primary" /> Active Session State
                </span>
                <Badge
                  variant={report?.auth.hasActiveSession ? "default" : "secondary"}
                  className="text-[10px]"
                >
                  {report?.auth.hasActiveSession ? "Authenticated Scholar" : "Anonymous / Guest"}
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
                <div className="p-2 rounded bg-background/80 border border-border/50">
                  <span className="text-[10px] text-muted-foreground block">USER ID</span>
                  <span className="font-mono text-[11px] break-all">
                    {report?.auth.userId || "Not authenticated via Supabase Auth"}
                  </span>
                </div>
                <div className="p-2 rounded bg-background/80 border border-border/50">
                  <span className="text-[10px] text-muted-foreground block">EMAIL</span>
                  <span className="font-medium">{report?.auth.email || "Guest Session"}</span>
                </div>
                <div className="p-2 rounded bg-background/80 border border-border/50">
                  <span className="text-[10px] text-muted-foreground block">
                    ISOLATED CLIENT SCOPE
                  </span>
                  <span
                    className="font-mono text-[11px] text-primary truncate block"
                    title={report?.auth.isolatedClientId}
                  >
                    {report?.auth.isolatedClientId}
                  </span>
                </div>
                <div className="p-2 rounded bg-background/80 border border-border/50">
                  <span className="text-[10px] text-muted-foreground block">TOKEN EXPIRATION</span>
                  <span className="font-mono text-[11px]">
                    {report?.auth.tokenExpiry || "Persistent local session"}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-lg border bg-card/70 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <Lock className="h-3.5 w-3.5 text-emerald-500" />
                <span>Multi-Tenant Row Level Security (RLS) Isolation</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                All study subjects, notes, documents, and bookmarks are partitioned strictly by the
                authenticated user ID. Cross-user access is blocked by PostgreSQL RLS security
                policies.
              </p>
            </div>
          </div>
        </TabsContent>

        {/* Tab 4: Config & Environment */}
        <TabsContent
          value="config"
          className="space-y-3 pt-3 flex-1 overflow-y-auto max-h-[380px] pr-1"
        >
          <div className="space-y-3">
            <div className="p-3.5 rounded-lg border bg-card/70 space-y-2.5">
              <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-primary" /> Supabase Connection Parameters
              </span>

              <div className="space-y-2 text-xs">
                <div>
                  <div className="flex justify-between text-[11px] text-muted-foreground mb-1">
                    <span>SUPABASE_URL</span>
                    <span className="font-mono text-[10px]">
                      {report?.config.isPlaceholderUrl ? "Placeholder" : "Configured"}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] p-2 rounded bg-background/90 border border-border/60 select-all">
                    {report?.config.urlMasked}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-muted-foreground mb-1">
                    <span>SUPABASE_PUBLISHABLE_KEY</span>
                    <span className="font-mono text-[10px] uppercase">
                      {report?.config.keyType}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] p-2 rounded bg-background/90 border border-border/60 select-all">
                    {report?.config.publishableKeyMasked}
                  </div>
                </div>
              </div>
            </div>

            {/* Server-Side Service Role status */}
            <div className="p-3.5 rounded-lg border bg-card/70 space-y-2">
              <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Server className="h-3.5 w-3.5 text-primary" /> Server-Side Backend Linkage
              </span>
              <div className="flex items-center justify-between text-xs p-2 rounded bg-background/80 border border-border/50">
                <span className="text-muted-foreground">Server Service Role Key</span>
                <Badge
                  variant={report?.serverHealth?.hasServiceRoleKey ? "outline" : "secondary"}
                  className="text-[10px]"
                >
                  {report?.serverHealth?.hasServiceRoleKey
                    ? "Configured"
                    : "Optional / Client-Direct"}
                </Badge>
              </div>
              {report?.serverHealth?.reachable && (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                  ✓ Backend server successfully reached Supabase endpoint (
                  {report.serverHealth.latencyMs}ms)
                </p>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
