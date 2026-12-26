import type { ReactNode } from "react";
import { Table } from "@/components/ui/table";

export function ManagementTable({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-lg border">
      <Table
        aria-label={label}
        className="[&_td]:h-14 [&_tr>:first-child]:pl-3 sm:[&_tr>:first-child]:pl-4 [&_tr>:last-child]:pr-3 sm:[&_tr>:last-child]:pr-4"
      >
        {children}
      </Table>
    </div>
  );
}
