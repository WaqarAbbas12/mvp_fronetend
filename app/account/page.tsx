import type { Metadata } from "next"
import { AccountDashboard } from "@/components/account-dashboard"

export const metadata: Metadata = {
  title: "Account & Security | SeroDeep AI",
  description: "Manage your SeroDeep AI profile, sessions, password, and workspace access.",
}

export default function AccountPage() {
  return <AccountDashboard />
}
