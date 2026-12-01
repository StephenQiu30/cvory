"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getStoredAuthSession } from "@/lib/auth-session";
import { EmailLoginCard } from "./email-auth-dialog";

export function LoginScreen({ destination }: { destination: string }) {
  const router = useRouter();
  useEffect(() => {
    if (getStoredAuthSession()) router.replace(destination);
  }, [destination, router]);
  return <EmailLoginCard onAuthenticated={() => router.replace(destination)} />;
}
