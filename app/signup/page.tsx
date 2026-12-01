import type { Metadata } from "next"
import { AuthFlow } from "@/components/auth-flow"

export const metadata: Metadata = {
  title: "Create account | SeroDeep AI",
  description: "Create a secure SeroDeep AI workspace for your team.",
}

export default function SignupPage() {
  return <AuthFlow mode="signup" />
}
