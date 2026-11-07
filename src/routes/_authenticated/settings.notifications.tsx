import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import {
  type ReminderFrequency,
  useNotificationSettings,
  useUpdateNotificationSettings,
} from "@/lib/atheneum";
import { useGoogleDrive, ATHENEUM_VAULT_FOLDER, GOOGLE_DRIVE_SCOPE } from "@/lib/google-drive";
import { BackButton } from "@/components/BackButton";
import { toast } from "sonner";
import {
  BellRing,
  Cloud,
  ExternalLink,
  HardDrive,
  CheckCircle2,
  Loader2,
  ShieldCheck,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/settings/notifications")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Notification settings — Atheneum" },
      {
        name: "description",
        content:
          "Choose which Atheneum email alerts you receive: new material notices and reminders about unfinished lectures.",
      },
      { property: "og:title", content: "Notification settings — Atheneum" },
      {
        property: "og:description",
        content: "Control new-material notices and unfinished-lecture reminders.",
      },
    ],
  }),
  component: NotificationSettingsPage,
});

function NotificationSettingsPage() {
  const { user } = useAuth();
  const { data, isLoading } = useNotificationSettings();
  const update = useUpdateNotificationSettings();
  const drive = useGoogleDrive();

  const [newMaterial, setNewMaterial] = useState(true);
  const [reminders, setReminders] = useState(true);
  const [frequency, setFrequency] = useState<ReminderFrequency>("weekly");
  const [contactEmail, setContactEmail] = useState("");

  useEffect(() => {
    if (!data) return;
    setNewMaterial(data.new_material_email);
    setReminders(data.watch_reminder_email);
    setFrequency(data.reminder_frequency);
    setContactEmail(data.contact_email ?? "");
  }, [data]);

  const dirty =
    !!data &&
    (data.new_material_email !== newMaterial ||
      data.watch_reminder_email !== reminders ||
      data.reminder_frequency !== frequency ||
      (data.contact_email ?? "") !== contactEmail);

  async function save() {
    const trimmed = contactEmail.trim();
    if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      toast.error("That email address doesn't look right.");
      return;
    }
    await update.mutateAsync({
      new_material_email: newMaterial,
      watch_reminder_email: reminders,
      reminder_frequency: frequency,
      contact_email: trimmed || null,
    });
    toast.success("Notification preferences saved");
  }

  async function handleDriveConnect() {
    try {
      await drive.connect();
      toast.success("Google Drive connected and Atheneum Vault verified!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to connect Google Drive");
    }
  }

  async function handleDriveDisconnect() {
    try {
      await drive.disconnect();
      toast.success("Google Drive disconnected from Atheneum");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to disconnect Google Drive");
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-8">
        <BackButton label="Back to previous" fallback="/dashboard" />
        <header className="space-y-2">
          <p className="eyebrow flex items-center gap-2">
            <BellRing className="h-4 w-4" aria-hidden /> Correspondence
          </p>
          <h1 className="font-serif text-4xl tracking-tight">Notification settings</h1>
          <p className="text-muted-foreground">
            Decide when Atheneum writes to you. Nothing else is ever sent to your inbox.
          </p>
        </header>

        {/* Google Drive Storage Settings Card */}
        <Card className="shadow-scholar border-primary/20">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="font-serif text-xl flex items-center gap-2">
                  <Cloud className="h-5 w-5 text-primary" /> Storage Provider: Google Drive
                </CardTitle>
                <CardDescription className="mt-1">
                  Direct-to-Cloud study storage isolated in each user's personal Google Drive.
                </CardDescription>
              </div>
              {drive.isConnected ? (
                <Badge className="bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 gap-1.5 px-2.5 py-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Status: Connected</span>
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="text-amber-700 dark:text-amber-300 border-amber-500/30 bg-amber-500/10 gap-1.5 px-2.5 py-1"
                >
                  <span>Status: Not connected</span>
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="rounded-lg border bg-muted/30 p-4 space-y-3 text-sm">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h4 className="font-semibold text-foreground flex items-center gap-1.5">
                    <HardDrive className="h-4 w-4 text-primary" /> Personal Storage Vault
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    Vault Folder:{" "}
                    <strong className="text-foreground">{ATHENEUM_VAULT_FOLDER}</strong>
                  </p>
                  {drive.account?.emailAddress ? (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400 font-mono">
                      Connected Account: <strong>{drive.account.emailAddress}</strong>
                    </p>
                  ) : drive.isConnected ? (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400 font-mono">
                      Connected Account: <strong>Active Session</strong>
                    </p>
                  ) : null}
                </div>
                {drive.folderWebViewLink && (
                  <Button asChild variant="outline" size="sm" className="h-8 gap-1 text-xs">
                    <a href={drive.folderWebViewLink} target="_blank" rel="noopener noreferrer">
                      <span>Open Vault</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1 border-t border-border/50">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>
                  Strict privacy scope:{" "}
                  <code className="text-[11px] bg-background px-1.5 py-0.5 rounded border">
                    {GOOGLE_DRIVE_SCOPE}
                  </code>{" "}
                  (Atheneum only accesses documents it creates in your personal Vault).
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <p className="text-xs text-muted-foreground max-w-sm">
                {drive.isConnected
                  ? "All study files and lectures uploaded or dropped are stored directly in your personal Google Drive."
                  : "Connect your personal Google Drive so your study materials are saved directly into your own Google Drive."}
              </p>
              {drive.isConnected ? (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleDriveConnect()}
                    disabled={drive.isLoading}
                    className="text-xs"
                  >
                    {drive.isLoading ? <Loader2 className="h-3 w-3 animate-spin mr-1.5" /> : null}
                    Switch Google Account
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleDriveDisconnect()}
                    disabled={drive.isLoading}
                    className="text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    Disconnect Google Drive
                  </Button>
                </div>
              ) : (
                <Button
                  size="sm"
                  onClick={() => void handleDriveConnect()}
                  disabled={drive.isLoading}
                  className="gap-2"
                >
                  {drive.isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Cloud className="h-4 w-4" />
                  )}
                  Connect Google Drive
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-scholar">
          <CardHeader>
            <CardTitle className="font-serif text-xl">Email alerts</CardTitle>
            <CardDescription>
              Alerts are sent to {contactEmail.trim() || user?.email || "your account address"}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-6">
                  <div className="space-y-1">
                    <Label htmlFor="new-material">New materials</Label>
                    <p className="text-sm text-muted-foreground">
                      Email me when a lecture, playlist or document is added to one of my subjects.
                    </p>
                  </div>
                  <Switch
                    id="new-material"
                    checked={newMaterial}
                    onCheckedChange={setNewMaterial}
                    aria-label="Email me about new materials"
                  />
                </div>

                <Separator />

                <div className="flex items-start justify-between gap-6">
                  <div className="space-y-1">
                    <Label htmlFor="reminders">Watched-video reminders</Label>
                    <p className="text-sm text-muted-foreground">
                      Nudge me about lectures I started but never finished.
                    </p>
                  </div>
                  <Switch
                    id="reminders"
                    checked={reminders}
                    onCheckedChange={setReminders}
                    aria-label="Send me reminders about unfinished lectures"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="frequency">Reminder cadence</Label>
                  <Select
                    value={frequency}
                    onValueChange={(v) => setFrequency(v as ReminderFrequency)}
                    disabled={!reminders}
                  >
                    <SelectTrigger id="frequency" className="sm:w-64">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <Separator />

                <div className="space-y-2">
                  <Label htmlFor="contact-email">Send alerts to a different address</Label>
                  <Input
                    id="contact-email"
                    type="email"
                    value={contactEmail}
                    placeholder={user?.email ?? "you@example.com"}
                    onChange={(e) => setContactEmail(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Leave blank to use your sign-in address.
                  </p>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <Button onClick={() => void save()} disabled={!dirty || update.isPending}>
                    {update.isPending ? "Saving…" : "Save preferences"}
                  </Button>
                  {dirty && <span className="text-xs text-muted-foreground">Unsaved changes</span>}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
