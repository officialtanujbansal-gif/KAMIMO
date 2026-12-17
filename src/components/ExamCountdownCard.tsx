import { useState, useEffect } from "react";
import { Calendar, Target, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export interface ExamTargetData {
  examName: string;
  examDate: string;
  subjectTrack?: string;
}

const STORAGE_KEY = "atheneum_student_exam_target";

const DEFAULT_TARGET: ExamTargetData = {
  examName: "Final Semester Examination",
  examDate: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  subjectTrack: "All Courses of Study",
};

export function ExamCountdownCard() {
  const [data, setData] = useState<ExamTargetData>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {
      // ignore
    }
    return DEFAULT_TARGET;
  });

  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [formExamName, setFormExamName] = useState(data.examName);
  const [formExamDate, setFormExamDate] = useState(data.examDate);
  const [formSubjectTrack, setFormSubjectTrack] = useState(data.subjectTrack || "");

  const [daysLeft, setDaysLeft] = useState<number>(0);
  const [isPassed, setIsPassed] = useState<boolean>(false);

  useEffect(() => {
    const calculateCountdown = () => {
      const targetTime = new Date(data.examDate).setHours(0, 0, 0, 0);
      const now = new Date().setHours(0, 0, 0, 0);
      const difference = targetTime - now;

      if (isNaN(targetTime) || difference < 0) {
        setDaysLeft(0);
        setIsPassed(true);
        return;
      }

      const days = Math.ceil(difference / (1000 * 60 * 60 * 24));
      setDaysLeft(days);
      setIsPassed(false);
    };

    calculateCountdown();
    const interval = setInterval(calculateCountdown, 1000 * 60);
    return () => clearInterval(interval);
  }, [data.examDate]);

  const handleOpenEdit = () => {
    setFormExamName(data.examName);
    setFormExamDate(data.examDate.slice(0, 10));
    setFormSubjectTrack(data.subjectTrack || "");
    setIsEditDialogOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formExamName.trim()) {
      toast.error("Please enter the exam title");
      return;
    }
    if (!formExamDate) {
      toast.error("Please select an exam date");
      return;
    }

    const updated: ExamTargetData = {
      examName: formExamName.trim(),
      examDate: formExamDate,
      subjectTrack: formSubjectTrack.trim() || "All Courses of Study",
    };

    setData(updated);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }

    setIsEditDialogOpen(false);
    toast.success("Exam countdown updated!");
  };

  const formattedDate = (() => {
    try {
      const d = new Date(data.examDate);
      if (isNaN(d.getTime())) return "TARGET DATE";
      return d
        .toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
        .toUpperCase();
    } catch {
      return data.examDate;
    }
  })();

  return (
    <>
      <div
        id="hero-exam-target-card"
        onClick={handleOpenEdit}
        className="relative overflow-hidden rounded-xl bg-background/70 border border-border p-3.5 sm:p-4 select-none w-full h-full flex flex-col justify-center cursor-pointer group transition-colors hover:border-primary/50"
        title="Click to customize exam countdown"
      >
        <div className="flex items-center justify-between gap-3 min-w-0 w-full">
          <div className="flex items-center justify-center shrink-0 min-w-[2.75rem] sm:min-w-[3.25rem]">
            <span className="font-serif text-3xl sm:text-4xl xl:text-5xl font-bold leading-none tracking-tight text-primary tabular-nums select-none">
              {isPassed ? "0" : daysLeft}
            </span>
          </div>

          <div className="flex flex-col justify-center items-start flex-1 min-w-0 pl-3 border-l border-border overflow-hidden">
            <div className="flex items-center justify-between w-full gap-1">
              <span className="font-sans font-bold text-xs tracking-[0.12em] text-foreground leading-tight truncate uppercase flex-1">
                {data.examName}
              </span>
              <span className="flex items-center text-muted-foreground group-hover:text-primary transition-colors shrink-0">
                <Pencil className="h-3 w-3" />
              </span>
            </div>

            <div className="flex items-center gap-2 my-1 w-full overflow-hidden">
              <span className="h-px w-4 bg-border shrink-0" />
              <div className="flex items-center gap-1 font-mono text-[11px] sm:text-xs font-medium tracking-tight text-muted-foreground truncate tabular-nums">
                <Calendar className="h-3 w-3 text-primary shrink-0" />
                <span className="truncate">{formattedDate}</span>
              </div>
            </div>

            <span className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground leading-tight truncate w-full uppercase">
              {isPassed ? "EXAM DATE REACHED" : "DAYS REMAINING"}
            </span>
          </div>
        </div>
      </div>

      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-serif text-xl">
              <Target className="h-5 w-5 text-primary" />
              <span>Customize Exam Countdown</span>
            </DialogTitle>
            <DialogDescription>
              Set your target exam name and test date to track your countdown.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="exam-name" className="text-xs font-semibold">
                Exam Title
              </Label>
              <Input
                id="exam-name"
                value={formExamName}
                onChange={(e) => setFormExamName(e.target.value)}
                placeholder="e.g. Final Semester Examination, SAT, USMLE"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exam-date" className="text-xs font-semibold">
                Exam Date
              </Label>
              <Input
                id="exam-date"
                type="date"
                value={formExamDate}
                onChange={(e) => setFormExamDate(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="subject-track" className="text-xs font-semibold">
                Track or Subject Focus (Optional)
              </Label>
              <Input
                id="subject-track"
                value={formSubjectTrack}
                onChange={(e) => setFormSubjectTrack(e.target.value)}
                placeholder="e.g. Computer Science, Medical Sciences"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Countdown</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
