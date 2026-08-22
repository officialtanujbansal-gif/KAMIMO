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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  const updateSubject = useUpdateSubject();

  useEffect(() => {
    if (open) {
      setName(initialName);
      setDescription(initialDescription || "");
      setColor(initialColor || SUBJECT_COLORS[0]);
    }
  }, [open, initialName, initialDescription, initialColor]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;

    try {
      await updateSubject.mutateAsync({
        id,
        name: name.trim(),
        description: description.trim() || null,
        color,
      });
      toast.success("Subject updated successfully");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update subject");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onClick={(e) => e.stopPropagation()}>
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">Edit subject</DialogTitle>
          <DialogDescription>
            Update the title, course description, or accent colour for this subject.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={`edit-subject-name-${id}`}>Subject Title</Label>
            <Input
              id={`edit-subject-name-${id}`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Organic Chemistry, Microeconomics"
              autoFocus
              required
            />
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
                <button
                  key={c}
                  type="button"
                  aria-label={`Colour ${c}`}
                  onClick={() => setColor(c)}
                  style={{ backgroundColor: c }}
                  className={cn(
                    "h-8 w-8 rounded-full border transition-transform",
                    color === c ? "scale-110 ring-2 ring-ring ring-offset-2" : "opacity-80",
                  )}
                />
              ))}
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={updateSubject.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={updateSubject.isPending || !name.trim()}>
              {updateSubject.isPending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
