import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { BrassShelfPlaque, RealBookcaseFrame } from "@/components/RealWoodShelf";
import { useUnsavedChangesWarning } from "@/hooks/useUnsavedChangesWarning";
import { SUBJECT_COLORS, useCreateSubject } from "@/lib/atheneum";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface AddSubjectDialogProps {
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function AddSubjectDialog({
  trigger,
  open: controlledOpen,
  onOpenChange: setControlledOpen,
}: AddSubjectDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = isControlled ? setControlledOpen || (() => {}) : setInternalOpen;

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(SUBJECT_COLORS[0]);
  const [examDate, setExamDate] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const create = useCreateSubject();

  const isDirty = Boolean(
    open && (name.trim() || description.trim() || examDate || color !== SUBJECT_COLORS[0]),
  );
  useUnsavedChangesWarning(isDirty && !create.isPending);

  const resetAndClose = () => {
    setName("");
    setDescription("");
    setColor(SUBJECT_COLORS[0]);
    setExamDate("");
    setNameError(null);
    setConfirmDiscard(false);
    setOpen(false);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && isDirty && !create.isPending) {
      setConfirmDiscard(true);
      return;
    }
    if (!next) {
      setNameError(null);
      setConfirmDiscard(false);
    }
    setOpen(next);
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setNameError("Please enter a subject or shelf name.");
      document.getElementById("subject-name")?.focus();
      return;
    }
    setNameError(null);
    try {
      await create.mutateAsync({
        name: name.trim(),
        description: description.trim() || null,
        color,
        exam_date: examDate || undefined,
      });
      toast.success(`“${name.trim()}” shelf built in your library`);
      resetAndClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create subject shelf");
    }
  }

  const submitDisabledReason = create.isPending
    ? "Creating your shelf…"
    : !name.trim()
      ? "Enter a shelf name above to create it"
      : undefined;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="sm:max-w-lg p-0 overflow-hidden">
        {/* Live Real Wooden Shelf Bay Preview */}
        <div className="bg-muted/40 border-b border-border px-4 sm:px-6 py-4 sm:py-5 space-y-3">
          <DialogHeader className="text-left space-y-1 pr-8">
            <DialogTitle className="font-serif text-xl sm:text-2xl font-semibold">
              Build a Subject Shelf
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Each subject is its own shelf bay. Open the shelf to place PDFs and YouTube playlists
              as hardcover books, then tuck extra readings inside each book as chapters.
            </DialogDescription>
          </DialogHeader>

          <RealBookcaseFrame innerClassName="px-4 pt-5 pb-0 min-h-[82px] flex items-end justify-between gap-4">
            <div className="flex items-end gap-1.5" aria-hidden="true">
              <div
                className="w-5 h-14 rounded-t-xs shadow-sm library-book-cloth transition-colors duration-200"
                style={{ backgroundColor: color }}
              />
              <div
                className="w-4 h-11 rounded-t-xs shadow-sm library-book-cloth opacity-85"
                style={{ backgroundColor: "#DC2626" }}
              />
              <div
                className="w-5 h-12 rounded-t-xs shadow-sm library-book-cloth opacity-85"
                style={{ backgroundColor: "#EAB308" }}
              />
            </div>
            <div className="pb-2.5 min-w-0">
              <BrassShelfPlaque label={name.trim() || "Your Subject Shelf"} accentColor={color} />
            </div>
          </RealBookcaseFrame>
        </div>

        <form noValidate onSubmit={submit} className="p-4 sm:p-6 space-y-4">
          {confirmDiscard && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-foreground"
            >
              <span className="font-medium">Discard your unsaved subject shelf?</span>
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
                  onClick={resetAndClose}
                  className="h-7 px-2.5 text-xs"
                >
                  Discard
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="subject-name" className="text-xs font-medium">
              Shelf / Subject Name
            </Label>
            <Input
              id="subject-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(null);
                if (confirmDiscard) setConfirmDiscard(false);
              }}
              placeholder="e.g. Organic Chemistry, Modern Architecture…"
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? "subject-name-error" : undefined}
              className={cn(
                "text-sm h-10",
                nameError && "border-destructive focus-visible:ring-destructive",
              )}
              autoFocus
            />
            {nameError && (
              <p
                id="subject-name-error"
                role="alert"
                className="text-xs font-medium text-destructive"
              >
                {nameError}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium">Shelf Spine &amp; Accent Color</Label>
            <div className="flex flex-wrap gap-2.5">
              {SUBJECT_COLORS.map((c) => (
                <ActionTooltip key={c} label={`Select shelf accent color ${c}`}>
                  <button
                    type="button"
                    onClick={() => setColor(c)}
                    className={cn(
                      "h-7 w-7 rounded-full transition-transform cursor-pointer",
                      color === c
                        ? "scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-background"
                        : "hover:scale-105 opacity-90 hover:opacity-100",
                    )}
                    style={{ backgroundColor: c }}
                    aria-label={`Select shelf accent color ${c}`}
                  />
                </ActionTooltip>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="subject-desc" className="text-xs font-medium">
                Shelf Label Note (Optional)
              </Label>
              <Textarea
                id="subject-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Syllabus focus or semester goal…"
                rows={2}
                className="text-xs resize-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="subject-exam" className="text-xs font-medium">
                Target Exam Date (Optional)
              </Label>
              <Input
                id="subject-exam"
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="text-xs h-9"
              />
            </div>
          </div>

          {!name.trim() && !nameError && (
            <p id="create-shelf-hint" className="text-[11px] text-muted-foreground">
              Enter a shelf name above to enable <strong>Create Shelf</strong>.
            </p>
          )}

          <DialogFooter className="pt-2 gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => handleOpenChange(false)}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={create.isPending || !name.trim()}
              title={submitDisabledReason}
              aria-describedby={!name.trim() ? "create-shelf-hint" : undefined}
              className="px-5 cursor-pointer disabled:cursor-not-allowed"
            >
              {create.isPending ? "Building…" : "Create Shelf"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
