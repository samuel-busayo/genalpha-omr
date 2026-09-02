import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  /** Show the icon-only square version */
  iconOnly?: boolean;
  /** Force light/dark variant */
  variant?: "light" | "dark";
}

/**
 * GenAlpha OMR logo mark.
 * Uses inline SVG to avoid external image dependencies.
 * Follows the GEDS logo usage guidelines.
 */
export function Logo({ className, iconOnly = false, variant = "dark" }: LogoProps) {
  const textColor = variant === "light" ? "#FFFFFF" : "#002147";
  const accentColor = "#FFD700";

  if (iconOnly) {
    return (
      <div className={cn("flex items-center justify-center", className)}>
        <svg
          width="36"
          height="36"
          viewBox="0 0 36 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label={`${APP_NAME} icon`}
        >
          <rect width="36" height="36" rx="8" fill="#002147" />
          <text
            x="50%"
            y="55%"
            dominantBaseline="middle"
            textAnchor="middle"
            fontSize="14"
            fontWeight="800"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fill={accentColor}
          >
            OMR
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div className={cn("flex items-center gap-2.5", className)} role="img" aria-label={APP_NAME}>
      {/* Icon */}
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect width="32" height="32" rx="7" fill="#002147" />
        <text
          x="50%"
          y="55%"
          dominantBaseline="middle"
          textAnchor="middle"
          fontSize="11"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fill={accentColor}
        >
          OMR
        </text>
      </svg>

      {/* Wordmark */}
      <div className="flex flex-col leading-none">
        <span
          style={{ color: textColor, fontFamily: "Plus Jakarta Sans, sans-serif" }}
          className="text-base font-extrabold tracking-tight"
        >
          GenAlpha
        </span>
        <span
          style={{ color: accentColor, fontFamily: "Space Grotesk, sans-serif" }}
          className="text-[12px] font-black uppercase tracking-[0.2em] -mt-1"
        >
          OMR
        </span>
      </div>
    </div>
  );
}
