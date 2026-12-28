import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <Button asChild size="sm" variant="ghost" className="mobile-control justify-self-start">
      {/* Native navigation replaces the old fragment when returning to a specific template. */}
      <a href={href}>
        <ArrowLeft data-icon="inline-start" />
        {children}
      </a>
    </Button>
  );
}
