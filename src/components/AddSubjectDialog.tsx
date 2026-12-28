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
import { BrassShelfPlaque, RealBookcaseFrame } from "@/components/RealWoodShelf";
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
      toast.success(`“${name.trim()}” shelf built in your library`);
      setName("");
      setDescription("");
      setExamDate("");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create subject shelf");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="sm:max-w-lg p-0 overflow-hidden">
        {/* Live Real Wooden Shelf Bay Preview */}
        <div className="bg-muted/40 border-b border-border px-6 py-5 space-y-3">
          <DialogHeader className="text-left space-y-1">
            <DialogTitle className="font-serif text-2xl font-semibold">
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

        <form onSubmit={submit} className="p-6 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="subject-name" className="text-xs font-medium">
              Shelf / Subject Name
            </Label>
            <Input
              id="subject-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Organic Chemistry, Modern Architecture…"
              required
              className="text-sm h-10"
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium">Shelf Spine &amp; Accent Color</Label>
            <div className="flex flex-wrap gap-2.5">
              {SUBJECT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={cn(
                    "h-7 w-7 rounded-full transition-transform cursor-pointer",
                    color === c
                      ? "scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-background"
                      : "hover:scale-105 opacity-90 hover:opacity-100",
                  )}
                  style={{ backgroundColor: c }}
                  title={`Select shelf accent color ${c}`}
                  aria-label={`Select shelf accent color ${c}`}
                />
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

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setOpen(false)}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={create.isPending || !name.trim()}
              className="px-5 cursor-pointer"
            >
              {create.isPending ? "Building…" : "Create Shelf"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
