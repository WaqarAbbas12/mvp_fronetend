import Link from "next/link"
import { ArrowUpRight, CircleHelp, FileText, LayoutDashboard, Settings2 } from "lucide-react"
import { AgentMark } from "@/components/serodeep-landing"
import type { AuthUser } from "@/lib/fastapi-auth"
import styles from "./app-shell.module.css"

type AppSection = "workspace" | "reports" | "account"

export function AppShell({ children, active, user }: { children: React.ReactNode; active: AppSection; user?: AuthUser | null }) {
  const links = [
    { href: "/workspace", label: "Workspace", icon: LayoutDashboard, key: "workspace" },
    { href: "/reports", label: "Reports", icon: FileText, key: "reports" },
    { href: "/account", label: "Account", icon: Settings2, key: "account" },
  ]

  return <div className={`${styles.app} ${active === "workspace" ? styles.appWorkspace : ""}`}>
    <header className={styles.header}>
      <Link className={styles.brand} href="/workspace" aria-label="SeroDeep AI workspace">
        <span className={styles.brandMark}><AgentMark /></span>
        <span>SeroDeep<span className={styles.brandAccent}> AI</span></span>
        <span className={styles.divider} />
        <span className={styles.productLabel}>MODEL FORENSICS</span>
      </Link>
      <nav className={styles.navigation} aria-label="Primary navigation">
        {links.map(({ href, label, icon: Icon, key }) => <Link key={key} href={href} className={active === key ? styles.navActive : styles.navLink} aria-current={active === key ? "page" : undefined}>
          <Icon aria-hidden="true" />{label}
        </Link>)}
      </nav>
      <div className={styles.headerActions}>
        <a className={styles.docsLink} href="/docs" target="_blank" rel="noreferrer"><CircleHelp aria-hidden="true" /> API docs <ArrowUpRight aria-hidden="true" /></a>
        {user ? <Link className={styles.userChip} href="/account" title={user.email}>
          <span className={styles.userAvatar}>{(user.name ?? user.full_name ?? user.email).slice(0, 1).toUpperCase()}</span>
          <span className={styles.userIdentity}><strong>{user.name ?? user.full_name ?? user.email.split("@")[0]}</strong><small>{user.role.replaceAll("_", " ")}</small></span>
        </Link> : <Link className={styles.signIn} href="/login">Sign in</Link>}
      </div>
    </header>
    {children}
  </div>
}
