import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileText,
  LayoutDashboard,
  ScanLine,
  Settings,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";

import Logo from "@/components/Logo";
import SignOutButton from "@/components/SignOutButton";

/** Every destination the command centre exposes. */
const NAV = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "Inspections", href: "/dashboard/inspections", icon: ScanLine },
  { label: "Uploads", href: "/dashboard/uploads", icon: UploadCloud },
  { label: "Reports", href: "/dashboard/reports", icon: FileText },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
];

/**
 * `/dashboard` is a prefix of every other route, so the overview only counts as
 * current on an exact match; the rest also match their own children.
 */
function isActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** "Inspector Azzam" → IA, "azzam@site.com" → AZ. */
function initials(label: string) {
  const words = label
    .replace(/@.*/, "")
    .split(/[\s._-]+/)
    .filter(Boolean);

  const first = words[0]?.[0] ?? "?";
  const second = words.length > 1 ? words[1][0] : (words[0]?.[1] ?? "");

  return (first + second).toUpperCase();
}

type UserProps = { userName: string; userEmail: string };

export function Sidebar({ userName, userEmail }: UserProps) {
  const pathname = usePathname();
  const name = userName || "Signed in";
  const subtitle = userName && userEmail && userName !== userEmail ? userEmail : "Field engineer";

  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-white/10 bg-white/[0.03] px-4 py-6 backdrop-blur-xl lg:flex">
      <Link
        href="/"
        className="flex items-center gap-2.5 rounded-xl px-2 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
      >
        <Logo />
      </Link>

      <nav aria-label="Command center" className="mt-9 space-y-1">
        {NAV.map(({ label, href, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none ${
                active
                  ? "border border-cyan-300/20 bg-cyan-400/10 font-medium text-cyan-200"
                  : "border border-transparent text-slate-400 hover:bg-white/5 hover:text-white"
              }`}
            >
              <Icon className="size-4 shrink-0" />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto space-y-4">
        <div className="rounded-xl border border-white/10 bg-white/5 p-3">
          <div className="flex items-center gap-2 text-[11px] font-medium tracking-[0.16em] text-emerald-300 uppercase">
            <ShieldCheck className="size-3.5" />
            Model online
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
            YOLOv8 · 4-quadrant sweep · 94% recall
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-white/5 p-3">
          <h2 className="text-[10px] font-medium tracking-[0.16em] text-slate-500 uppercase">
            User profile
          </h2>

          <div className="mt-3 flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-cyan-300 to-sky-500 text-xs font-bold text-slate-950">
              {initials(name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{name}</p>
              <p className="truncate text-xs text-slate-500">{subtitle}</p>
            </div>
          </div>

          <SignOutButton />
        </div>
      </div>
    </aside>
  );
}

/** The same destinations as a scrollable strip, for widths below `lg`. */
export function MobileNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Command center"
      className="relative z-10 flex gap-1.5 overflow-x-auto border-b border-white/10 bg-white/[0.02] px-4 py-2.5 lg:hidden"
    >
      {NAV.map(({ label, href, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors ${
              active
                ? "border-cyan-300/25 bg-cyan-400/10 font-medium text-cyan-200"
                : "border-white/10 text-slate-400 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Icon className="size-3.5" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
