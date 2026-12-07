import { ChevronIcon } from "../icons";

interface Action {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

export function StepFooter({ hint, back, next }: { hint?: string; back?: Action; next: Action }) {
  return (
    <footer className="bx-no-print flex shrink-0 flex-col gap-3 border-t border-white/5 bg-[#1f2025] px-4 py-3 sm:flex-row sm:items-center sm:px-8">
      <p className="flex-1 text-xs text-neutral-500">{hint}</p>
      <div className="flex gap-2">
        {back && (
          <button type="button" onClick={back.onClick} className="rounded-md px-4 py-2 text-sm text-neutral-300 hover:bg-white/5 hover:text-white">
            {back.label}
          </button>
        )}
        <button
          type="button"
          onClick={next.onClick}
          disabled={next.disabled}
          className="flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-medium text-[#0f1f1e] hover:bg-accent-strong disabled:opacity-40"
        >
          {next.label}
          <ChevronIcon />
        </button>
      </div>
    </footer>
  );
}
