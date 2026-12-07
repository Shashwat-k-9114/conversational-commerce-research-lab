import type { Metadata } from "next";
import { Wordmark } from "@/components/Brand";
import { LoginForm } from "../AuthForm";

export const metadata: Metadata = { title: "Researcher sign in" };
export default function Login() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-[400px] flex-col justify-center px-5 py-10">
      <Wordmark />
      <h1 className="mt-8 text-xl font-semibold">Researcher sign in</h1>
      <p className="mt-1 mb-6 text-sm text-ink-3">Access is limited to the study researchers. Accounts are created by invitation only.</p>
      <LoginForm />
    </main>
  );
}
