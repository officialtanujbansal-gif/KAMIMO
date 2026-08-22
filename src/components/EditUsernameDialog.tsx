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
import { User, Loader2, Check } from "lucide-react";
import { toast } from "sonner";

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

  useEffect(() => {
    if (open) {
      setUsername(currentUsername);
      setError(null);
    }
  }, [open, currentUsername]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = username.trim();

    if (!trimmed) {
      setError("Username cannot be empty");
      return;
    }

    if (trimmed.length < 2) {
      setError("Username must be at least 2 characters");
      return;
    }

    if (trimmed.length > 50) {
      setError("Username must not exceed 50 characters");
      return;
    }

    try {
      setIsSaving(true);
      setError(null);
      await onSave(trimmed);
      toast.success(`Username updated to "${trimmed}"`);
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md p-0 overflow-hidden border-border bg-card shadow-2xl">
        <form onSubmit={handleSubmit}>
          <div className="p-6 pb-4">
            <DialogHeader>
              <div className="flex items-center gap-2.5 mb-1">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <DialogTitle className="font-serif text-xl font-semibold">
                    Edit Username
                  </DialogTitle>
                  <DialogDescription className="text-xs text-muted-foreground">
                    Update your scholar name displayed across Atheneum.
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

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
                  }}
                  placeholder="e.g. Marie Curie"
                  maxLength={50}
                  className="h-10 text-sm font-medium"
                  autoFocus
                  disabled={isSaving}
                />
                <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-0.5">
                  <span>Visible in study views and the AI Tutor</span>
                  <span>{username.trim().length}/50</span>
                </div>
              </div>

              {error && (
                <div className="rounded-md bg-destructive/10 border border-destructive/20 p-2.5 text-xs text-destructive">
                  {error}
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="bg-muted/30 px-6 py-3 border-t flex flex-row items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={isSaving} className="gap-1.5 min-w-24">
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
