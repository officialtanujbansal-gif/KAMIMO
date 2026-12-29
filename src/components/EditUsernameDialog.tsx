import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUnsavedChangesWarning } from "@/hooks/useUnsavedChangesWarning";
import { User, Loader2, Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface EditUsernameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUsername: string;
  onSave: (newUsername: string) => Promise<string | void>;
}

export function EditUsernameDialog({
  open,
  onOpenChange,
  currentUsername,
  onSave,
}: EditUsernameDialogProps) {
  const [username, setUsername] = useState(currentUsername);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    if (open) {
      setUsername(currentUsername);
      setError(null);
      setConfirmDiscard(false);
    }
  }, [open, currentUsername]);

  const isDirty = Boolean(open && username !== currentUsername);
  useUnsavedChangesWarning(isDirty && !isSaving);

  const handleOpenChange = (next: boolean) => {
    if (!next && isDirty && !isSaving) {
      setConfirmDiscard(true);
      return;
    }
    if (!next) setConfirmDiscard(false);
    onOpenChange(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = username.trim();

    if (!trimmed) {
      setError("Username cannot be empty");
      document.getElementById("username-input")?.focus();
      return;
    }

    if (trimmed.length < 2) {
      setError("Username must be at least 2 characters");
      document.getElementById("username-input")?.focus();
      return;
    }

    if (trimmed.length > 50) {
      setError("Username must not exceed 50 characters");
      document.getElementById("username-input")?.focus();
      return;
    }

    try {
      setIsSaving(true);
      setError(null);
      await onSave(trimmed);
      toast.success(`Username updated to "${trimmed}"`);
      setConfirmDiscard(false);
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update username";
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md p-0 overflow-hidden border-border bg-card shadow-2xl">
        <form noValidate onSubmit={handleSubmit}>
          <div className="p-4 sm:p-6 pb-4">
            <DialogHeader>
              <div className="flex items-center gap-2.5 mb-1 pr-6">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <DialogTitle className="font-serif text-xl font-semibold">
                    Edit Username
                  </DialogTitle>
                  <DialogDescription className="text-xs text-muted-foreground">
                    Update your scholar name displayed across Kamimo.
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            {confirmDiscard && (
              <div
                role="alert"
                className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-foreground"
              >
                <span className="font-medium">Discard your unsaved username change?</span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setConfirmDiscard(false)}
                    className="h-7 px-2 text-xs"
                  >
                    Keep editing
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => {
                      setConfirmDiscard(false);
                      onOpenChange(false);
                    }}
                    className="h-7 px-2.5 text-xs"
                  >
                    Discard
                  </Button>
                </div>
              </div>
            )}

            <div className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="username-input" className="text-xs font-medium">
                  Display Username
                </Label>
                <Input
                  id="username-input"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError(null);
                    if (confirmDiscard) setConfirmDiscard(false);
                  }}
                  placeholder="e.g. Marie Curie"
                  maxLength={50}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? "username-error" : undefined}
                  className={cn(
                    "h-10 text-sm font-medium",
                    error && "border-destructive focus-visible:ring-destructive",
                  )}
                  autoFocus
                  disabled={isSaving}
                />
                {error && (
                  <p
                    id="username-error"
                    role="alert"
                    className="text-xs font-medium text-destructive"
                  >
                    {error}
                  </p>
                )}
                <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-0.5">
                  <span>Visible in study views and the AI Tutor</span>
                  <span>{username.trim().length}/50</span>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="bg-muted/30 px-4 sm:px-6 py-3 border-t flex flex-row items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleOpenChange(false)}
              disabled={isSaving}
              title={isSaving ? "Saving username…" : undefined}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSaving}
              title={isSaving ? "Saving username…" : undefined}
              className="gap-1.5 min-w-24"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Saving…</span>
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Save</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
