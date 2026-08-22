import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Pencil } from "lucide-react";

/**
 * Click-to-edit text. Renders as plain text until clicked, then becomes an
 * input (or textarea). Enter or blur saves, Escape cancels.
 */
export function InlineEdit({
  value = "",
  onSave,
  className,
  inputClassName,
  multiline = false,
  placeholder = "Click to edit",
  label,
}: {
  value?: string | null;
  onSave: (next: string) => void | Promise<void>;
  className?: string;
  inputClassName?: string;
  multiline?: boolean;
  placeholder?: string;
  label: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const ref = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  useEffect(() => setDraft(value ?? ""), [value]);
  useEffect(() => {
    if (editing) ref.current?.focus();
  }, [editing]);

  async function commit() {
    setEditing(false);
    const next = draft.trim();
    if (next === (value ?? "").trim()) return;
    await onSave(next);
  }

  if (editing) {
    const shared = {
      value: draft ?? "",
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setDraft(e.target.value),
      onBlur: () => void commit(),
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === "Escape") {
          setDraft(value ?? "");
          setEditing(false);
        }
        if (e.key === "Enter" && (!multiline || e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          void commit();
        }
      },
      "aria-label": label,
      placeholder,
      className: inputClassName,
    };
    return multiline ? (
      <Textarea {...shared} rows={3} ref={ref as React.RefObject<HTMLTextAreaElement>} />
    ) : (
      <Input {...shared} ref={ref as React.RefObject<HTMLInputElement>} />
    );
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      title={`Edit ${label.toLowerCase()}`}
      className={cn(
        "group inline-flex max-w-full items-start gap-2 rounded text-left hover:bg-muted/60",
        className,
      )}
    >
      <span className={cn("min-w-0", !value && "text-muted-foreground")}>
        {value || placeholder}
      </span>
      <Pencil
        className="mt-1 h-3.5 w-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-60"
        aria-hidden
      />
    </button>
  );
}
