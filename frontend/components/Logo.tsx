import Image from "next/image";

/**
 * The CrackSight wordmark: the brand image, bobbing gently.
 *
 * Used on the login and sign-up pages and in the dashboard sidebar; the landing
 * nav carries the same image inline in `components/landing/markup.js`.
 *
 * `logo-text.png` is flat #070b18 behind the lettering, so the tile is painted
 * the same colour and rounded — the plate reads as part of the mark instead of
 * a black rectangle sitting on the glass.
 */
export default function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`logo-float inline-flex bg-[#070b18] ${className}`}>
      <Image
        src="/logo-text.png"
        alt="CrackSight"
        width={1465}
        height={420}
        className="h-9 w-auto rounded-lg"
      />
    </span>
  );
}
