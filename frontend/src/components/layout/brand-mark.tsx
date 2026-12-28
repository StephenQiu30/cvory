import Image from "next/image";

function BrandMark() {
  return (
    <Image
      src="/brand/cvory-mark.svg"
      alt=""
      width={20}
      height={20}
      className="shrink-0 dark:invert"
      unoptimized
    />
  );
}

export function SiteBrand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2 text-lg font-semibold tracking-tight">
      <BrandMark />
      <span className={compact ? "hidden sm:inline" : undefined}>简序</span>
    </span>
  );
}
