import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * PasswordField
 *
 * An `Input` with a reveal toggle, sized for a thumb rather than a cursor —
 * auth is the one place where a mistyped character costs a whole round trip.
 *
 * Declared at module scope on purpose: defined inside a page it would be a new
 * component type on every render, and React would remount the input and drop
 * the caret on every keystroke.
 */
export function PasswordField({
  id,
  value,
  show,
  onToggle,
  onChange,
  placeholder,
  autoComplete,
  required = true,
  className,
}: {
  id: string;
  value: string;
  show: boolean;
  onToggle: () => void;
  onChange: (v: string) => void;
  placeholder: string;
  autoComplete?: string;
  required?: boolean;
  className?: string;
}) {
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        className={cn("h-11 pr-11", className)}
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label={show ? "Hide password" : "Show password"}
        tabIndex={-1}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-[--color-muted-foreground] transition-colors hover:text-[--color-foreground]"
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}
