const options: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
};
const minute = new Intl.DateTimeFormat("zh-CN", options);
const second = new Intl.DateTimeFormat("zh-CN", { ...options, second: "2-digit" });

export function formatTimestamp(value: string, showSeconds = false) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : (showSeconds ? second : minute).format(date);
}

export function Timestamp({ value, showSeconds }: { value: string | null; showSeconds?: boolean }) {
  return value ? (
    <time className="text-muted-foreground tabular-nums" dateTime={value}>
      {formatTimestamp(value, showSeconds)}
    </time>
  ) : (
    <>—</>
  );
}
