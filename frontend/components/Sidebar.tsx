import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  FileText,
  LayoutDashboard,
  Menu,
  ScanLine,
  Settings,
  UploadCloud,
  X,
} from "lucide-react";

import Logo from "@/components/Logo";
import ModelStatus from "@/components/ModelStatus";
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

/**
 * The links and the account block, shared by the desktop sidebar and the drawer.
 * `onNavigate` lets the drawer close itself as soon as a link is followed, which
 * is cheaper and more direct than watching the pathname from an effect.
 */
function SidebarBody({
  userName,
  userEmail,
  onNavigate,
}: UserProps & { onNavigate?: () => void }) {
  const pathname = usePathname();
  const name = userName || "Signed in";
  const subtitle = userEmail && userEmail !== name ? userEmail : "";

  return (
    <>
      <nav aria-label="Command center" className="mt-9 space-y-1">
        {NAV.map(({ label, href, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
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
        <ModelStatus />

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
              {subtitle ? (
                <p className="truncate text-xs text-slate-500">{subtitle}</p>
              ) : null}
            </div>
          </div>

          <SignOutButton />
        </div>
      </div>
    </>
  );
}

export function Sidebar({ userName, userEmail }: UserProps) {
  return (
    <aside
      data-print="hide"
      className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-white/10 bg-white/[0.03] px-4 py-6 backdrop-blur-xl lg:flex"
    >
      <Link
        href="/"
        className="flex items-center gap-2.5 rounded-xl px-2 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
      >
        <Logo />
      </Link>

      <SidebarBody userName={userName} userEmail={userEmail} />
    </aside>
  );
}

/**
 * Below `lg` the sidebar collapses into a hamburger: a compact bar holding the
 * menu button, and a drawer carrying the same links, model panel and account
 * block the desktop sidebar shows.
 */
export function MobileNav({ userName, userEmail }: UserProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);

    // The page behind the drawer should not scroll while it is open.
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <div data-print="hide" className="relative z-30 lg:hidden">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-white/[0.02] px-4 py-2.5">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          aria-expanded={open}
          aria-controls="cs-mobile-drawer"
          className="grid size-10 place-items-center rounded-xl border border-white/15 bg-white/5 text-slate-200 transition-colors hover:border-cyan-300/40 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
        >
          <Menu aria-hidden className="size-5" />
        </button>

        <Link
          href="/"
          className="rounded-lg focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
        >
          <Logo />
        </Link>

        {/* Keeps the logo centred against the menu button. */}
        <span aria-hidden className="size-10" />
      </div>

      {open ? (
        <div
          id="cs-mobile-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Command center menu"
          className="fixed inset-0 z-50"
        >
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
            className="absolute inset-0 h-full w-full cursor-default bg-[#02040a]/70 backdrop-blur-sm motion-safe:animate-[cs-fade-in_200ms_ease-out]"
          />

          <div className="relative flex h-full w-[min(18rem,85vw)] flex-col overflow-y-auto border-r border-white/10 bg-[#070b14] px-4 py-5 shadow-2xl motion-safe:animate-[cs-drawer-in_240ms_cubic-bezier(0.16,1,0.3,1)]">
            <div className="flex items-center justify-between gap-2">
              <Link
                href="/"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-1 focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
              >
                <Logo />
              </Link>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="grid size-9 place-items-center rounded-lg border border-white/10 text-slate-400 transition-colors hover:bg-white/5 hover:text-white focus-visible:ring-2 focus-visible:ring-cyan-300/60 focus-visible:outline-none"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>

            <SidebarBody
              userName={userName}
              userEmail={userEmail}
              onNavigate={() => setOpen(false)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
