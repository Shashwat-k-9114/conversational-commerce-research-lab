import type { Metadata } from "next";
import { Wordmark } from "@/components/Brand";
import { SetupForm } from "../AuthForm";

export const metadata: Metadata = { title: "Set up your account" };
export default async function Setup({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-[420px] flex-col justify-center px-5 py-10">
      <Wordmark />
      <h1 className="mt-8 text-xl font-semibold">Set your password</h1>
      <p className="mt-1 mb-6 text-sm text-ink-3">This one-time link lets you choose your own password. Nobody else, including the developer, knows it.</p>
      {token ? <SetupForm token={token.slice(0, 100)} /> : <p className="notice notice-danger">This setup link is incomplete.</p>}
    </main>
  );
}
