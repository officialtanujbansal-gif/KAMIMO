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
  examDate: string; // ISO String (e.g. "2026-10-15")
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

  // Days left state
  const [daysLeft, setDaysLeft] = useState<number>(0);
  const [isPassed, setIsPassed] = useState<boolean>(false);

  // Calculate remaining days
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

  // Format date display (e.g. "OCTOBER 15, 2026")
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
        className="relative overflow-hidden rounded-2xl bg-[#fdfcfb] dark:bg-[#1a1c1e] border border-[#e5e5e5] dark:border-[#2e3034] p-3 sm:p-4 shadow-[0_2px_8px_rgba(0,0,0,0.03)] select-none w-full h-full flex flex-col justify-center cursor-pointer group transition-colors hover:border-[#d1d5db] dark:hover:border-[#3e4248]"
        title="Click to customize exam countdown"
      >
        {/* Decorative ambient subtle glow */}
        <div className="absolute -right-8 -top-8 w-28 h-28 bg-amber-500/5 rounded-full blur-2xl pointer-events-none" />

        <div className="relative flex items-center justify-between gap-2.5 sm:gap-3.5 min-w-0 w-full">
          {/* Giant Days Left Number (matching DigitalClock date number style) */}
          <div className="relative flex items-center justify-center shrink-0 min-w-[2.5rem] xs:min-w-[3rem] sm:min-w-[3.5rem]">
            <span className="font-serif text-3xl xs:text-4xl sm:text-4xl md:text-5xl xl:text-6xl font-bold leading-none tracking-tighter text-amber-600/85 dark:text-amber-500/85 drop-shadow-xs select-none">
              {isPassed ? "0" : daysLeft}
            </span>
          </div>

          {/* Typographic Exam Name, Date & Countdown Label Stack */}
          <div className="flex flex-col justify-center items-start flex-1 min-w-0 pl-2.5 sm:pl-3 border-l border-[#e5e5e5] dark:border-[#2e3034] overflow-hidden">
            {/* Exam Name in bold tracked uppercase */}
            <div className="flex items-center justify-between w-full gap-1">
              <span className="font-sans font-extrabold text-xs sm:text-sm tracking-[0.14em] text-[#111827] dark:text-[#f9fafb] leading-tight truncate uppercase flex-1">
                {data.examName}
              </span>
              <span className="flex items-center gap-1 text-[10px] font-sans font-semibold text-muted-foreground group-hover:text-primary transition-colors shrink-0">
                <Pencil className="h-2.5 w-2.5" />
              </span>
            </div>

            {/* Middle row: Accent hairline + formatted target date */}
            <div className="flex items-center gap-1.5 sm:gap-2 my-1 w-full overflow-hidden">
              <span className="h-px w-3.5 sm:w-5 bg-[#d1d5db] dark:bg-[#4b5563] shrink-0" />
              <div className="flex items-center gap-1 font-mono text-[11px] sm:text-xs font-semibold tracking-tight text-[#374151] dark:text-[#d1d5db] truncate">
                <Calendar className="h-3 w-3 text-amber-600 dark:text-amber-400 shrink-0 stroke-[2.2]" />
                <span className="truncate">{formattedDate}</span>
              </div>
            </div>

            {/* Bottom row: DAYS REMAINING wide-tracked uppercase */}
            <span className="font-sans font-black text-[10px] sm:text-xs tracking-[0.18em] text-[#1f2937] dark:text-[#e5e7eb] leading-tight truncate w-full uppercase">
              {isPassed ? "EXAM DATE REACHED" : "DAYS REMAINING"}
            </span>
          </div>
        </div>
      </div>

      {/* Edit Target & Exam Date Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-serif text-xl">
              <Target className="h-5 w-5 text-amber-500" />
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
              <Button type="submit" className="shadow-scholar">
                Save Countdown
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
