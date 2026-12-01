import Image from "next/image";

export function BrandMark() {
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
