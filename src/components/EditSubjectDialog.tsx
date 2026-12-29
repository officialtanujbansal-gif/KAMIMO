import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useUnsavedChangesWarning } from "@/hooks/useUnsavedChangesWarning";
import { SUBJECT_COLORS, useUpdateSubject } from "@/lib/atheneum";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface EditSubjectDialogProps {
  id: string;
  initialName: string;
  initialDescription?: string | null;
  initialColor?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EditSubjectDialog({
  id,
  initialName,
  initialDescription = "",
  initialColor = SUBJECT_COLORS[0],
  open,
  onOpenChange,
}: EditSubjectDialogProps) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription || "");
  const [color, setColor] = useState(initialColor || SUBJECT_COLORS[0]);
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const updateSubject = useUpdateSubject();

  useEffect(() => {
    if (open) {
      setName(initialName);
      setDescription(initialDescription || "");
      setColor(initialColor || SUBJECT_COLORS[0]);
      setNameError(null);
      setConfirmDiscard(false);
    }
  }, [open, initialName, initialDescription, initialColor]);

  const isDirty = Boolean(
    open &&
    (name !== initialName ||
      description !== (initialDescription || "") ||
      color !== (initialColor || SUBJECT_COLORS[0])),
  );
  useUnsavedChangesWarning(isDirty && !updateSubject.isPending);

  const handleOpenChange = (next: boolean) => {
    if (!next && isDirty && !updateSubject.isPending) {
      setConfirmDiscard(true);
      return;
    }
    if (!next) setConfirmDiscard(false);
    onOpenChange(next);
  };

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setNameError("Subject title cannot be empty.");
      document.getElementById(`edit-subject-name-${id}`)?.focus();
      return;
    }
    setNameError(null);

    try {
      await updateSubject.mutateAsync({
        id,
        name: name.trim(),
        description: description.trim() || null,
        color,
      });
      toast.success("Subject updated successfully");
      setConfirmDiscard(false);
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update subject");
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent onClick={(e) => e.stopPropagation()}>
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">Edit subject</DialogTitle>
          <DialogDescription>
            Update the title, course description, or accent colour for this subject.
          </DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          {confirmDiscard && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-foreground"
            >
              <span className="font-medium">Discard unsaved edits to this subject?</span>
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

          <div className="space-y-2">
            <Label htmlFor={`edit-subject-name-${id}`}>Subject Title</Label>
            <Input
              id={`edit-subject-name-${id}`}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(null);
                if (confirmDiscard) setConfirmDiscard(false);
              }}
              placeholder="e.g. Organic Chemistry, Microeconomics"
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? `edit-subject-name-error-${id}` : undefined}
              className={cn(nameError && "border-destructive focus-visible:ring-destructive")}
              autoFocus
            />
            {nameError && (
              <p
                id={`edit-subject-name-error-${id}`}
                role="alert"
                className="text-xs font-medium text-destructive"
              >
                {nameError}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor={`edit-subject-desc-${id}`}>Description</Label>
            <Textarea
              id={`edit-subject-desc-${id}`}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Syllabus, key topics, or course notes…"
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label>Colour Accent</Label>
            <div className="flex flex-wrap gap-2">
              {SUBJECT_COLORS.map((c) => (
                <ActionTooltip key={c} label={`Select colour ${c}`}>
                  <button
                    type="button"
                    aria-label={`Colour ${c}`}
                    onClick={() => setColor(c)}
                    style={{ backgroundColor: c }}
                    className={cn(
                      "h-8 w-8 rounded-full border transition-transform cursor-pointer",
                      color === c
                        ? "scale-110 ring-2 ring-ring ring-offset-2"
                        : "opacity-85 hover:opacity-100",
                    )}
                  />
                </ActionTooltip>
              ))}
            </div>
          </div>

          {!name.trim() && !nameError && (
            <p id={`edit-subject-hint-${id}`} className="text-[11px] text-muted-foreground">
              Enter a subject title to enable <strong>Save changes</strong>.
            </p>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={updateSubject.isPending}
              title={updateSubject.isPending ? "Saving changes…" : undefined}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={updateSubject.isPending || !name.trim()}
              title={
                updateSubject.isPending
                  ? "Saving changes…"
                  : !name.trim()
                    ? "Enter a subject title first"
                    : undefined
              }
              aria-describedby={!name.trim() ? `edit-subject-hint-${id}` : undefined}
            >
              {updateSubject.isPending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
