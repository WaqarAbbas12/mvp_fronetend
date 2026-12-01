import type { Metadata } from "next"
import { AuthFlow } from "@/components/auth-flow"

export const metadata: Metadata = {
  title: "Sign in | SeroDeep AI",
  description: "Securely sign in to your SeroDeep AI model analysis workspace.",
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  return <AuthFlow mode="login" googleAuthError={error === "google"} />
}
