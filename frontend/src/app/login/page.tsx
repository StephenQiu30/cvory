import { redirect } from "next/navigation";
import { SUPPORTED_TEMPLATE_IDS } from "@/lib/contract/contract";

const destinations = new Set([
  "/",
  "/resumes",
  "/account",
  ...SUPPORTED_TEMPLATE_IDS.flatMap((id) => [`/templates/${id}`, `/templates/${id}?from=resumes`]),
]);

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  const target = typeof next === "string" && destinations.has(next) ? next : "/";
  const separator = target.includes("?") ? "&" : "?";
  redirect(`${target}${separator}login=1`);
}
