import { Logo } from "./Logo";
import { APP_NAME } from "@/lib/constants";

interface PlaceholderPageProps {
  title: string;
}

/**
 * Temporary placeholder — shown during Phase 1 for routes not yet implemented.
 * Replaced by real page components in subsequent phases.
 */
export function PlaceholderPage({ title }: PlaceholderPageProps) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-6 p-8">
      <Logo />
      <div className="text-center">
        <h1 className="text-2xl font-bold text-foreground font-dashboard">{title}</h1>
        <p className="text-sm text-muted-foreground mt-2">
          This page is under construction — coming in a future phase.
        </p>
      </div>
      <div className="app-card p-4 text-xs text-muted-foreground font-mono">
        {APP_NAME} · Phase 1 Scaffold
      </div>
    </div>
  );
}
