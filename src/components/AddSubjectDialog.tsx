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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  const create = useCreateSubject();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    try {
      await create.mutateAsync({
        name: name.trim(),
        description: description.trim() || null,
        color,
        exam_date: examDate || undefined,
      });
      toast.success(`Subject "${name.trim()}" added to your workspace`);
      setName("");
      setDescription("");
      setExamDate("");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add subject");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-sans text-xl font-bold">Add Academic Subject</DialogTitle>
          <DialogDescription className="text-xs">
            Create a course of study to gather video lectures, playlists, and reading documents.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="subject-name" className="text-xs font-semibold">
              Subject Title
            </Label>
            <Input
              id="subject-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Distributed Systems & Cloud Computing"
              required
              className="text-xs"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="subject-desc" className="text-xs font-semibold">
              Description / Goals (Optional)
            </Label>
            <Textarea
              id="subject-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Key concepts, syllabus overview, or semester targets..."
              rows={2}
              className="text-xs resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="subject-exam" className="text-xs font-semibold">
              Target Exam Date (Optional)
            </Label>
            <Input
              id="subject-exam"
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Color Tag</Label>
            <div className="flex flex-wrap gap-2 pt-1">
              {SUBJECT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={cn(
                    "h-6 w-6 rounded-full transition-transform",
                    color === c
                      ? "scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-background"
                      : "hover:scale-105",
                  )}
                  style={{ backgroundColor: c }}
                  title={c}
                />
              ))}
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={create.isPending || !name.trim()}>
              {create.isPending ? "Creating..." : "Create Subject"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
