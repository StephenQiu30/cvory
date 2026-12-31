import { Text } from "@/components/ui/typeset";
import Image from "next/image";

export function BrandMark({ inverse = false }: { inverse?: boolean }) {
  return (
    <Image
      src="/brand/cvory-mark.svg"
      alt=""
      width={inverse ? 24 : 20}
      height={inverse ? 24 : 20}
      className={inverse ? "shrink-0 invert dark:invert-0" : "shrink-0 dark:invert"}
      unoptimized
    />
  );
}

export function SiteBrand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2 text-lg font-semibold tracking-tight">
      <BrandMark />
      <Text as="span" className={compact ? "hidden sm:inline" : undefined}>
        简序
      </Text>
    </span>
  );
}
