import { ScanLine } from "lucide-react";

/**
 * The CrackSight wordmark: a cyan scanning icon in a glass tile beside the name.
 * Used on the login page and the dashboard sidebar; the landing nav carries the
 * same mark inlined in `components/landing/markup.js`, so all three match.
 */
export default function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-cyan-400/30 bg-cyan-400/10">
        <ScanLine
          aria-hidden
          className="size-4 text-cyan-400 drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]"
        />
      </span>
      <span className="bg-gradient-to-r from-white to-cyan-400 bg-clip-text text-lg font-extrabold tracking-tight text-transparent">
        CrackSight
      </span>
    </span>
  );
}
