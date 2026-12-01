import type { Metadata } from "next";
import { BasicLayout } from "@/components/layout/basic-layout";
import { LoginScreen } from "@/components/auth/login-screen";
import { SUPPORTED_TEMPLATE_IDS } from "@/lib/contract/contract";

export const metadata: Metadata = { title: "登录 · 简序" };
const destinations = new Set([
  "/",
  "/resumes",
  "/account",
  ...SUPPORTED_TEMPLATE_IDS.flatMap((id) => [`/templates/${id}`, `/templates/${id}?from=resumes`]),
]);

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  const destination = typeof next === "string" && destinations.has(next) ? next : "/resumes";
  return (
    <BasicLayout muted>
      <div className="flex flex-1 items-center justify-center">
        <LoginScreen destination={destination} />
      </div>
    </BasicLayout>
  );
}
