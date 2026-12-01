import Link from "next/link"
import { BookOpen, FileBarChart2, Home, LayoutDashboard, LogIn, PanelLeftClose, PanelLeftOpen, Plus, Settings2, ShieldCheck, X, type LucideIcon } from "lucide-react"
import { AgentMark } from "@/components/serodeep-landing"
import { roleLabel, type AuthUser } from "@/lib/fastapi-auth"
import { cn } from "@/lib/utils"
import styles from "./workspace-shell.module.css"

type NavItem = { href: string; label: string; icon: LucideIcon; active?: boolean; external?: boolean }

const pages: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/workspace", label: "Workspace", icon: LayoutDashboard, active: true },
  { href: "/reports", label: "Reports", icon: FileBarChart2 },
  { href: "/account", label: "Account & access", icon: Settings2 },
]

const resources: NavItem[] = [
  { href: "/docs", label: "API documentation", icon: BookOpen, external: true },
  { href: "/#pipeline", label: "How the pipeline works", icon: ShieldCheck },
]

type WorkspaceSidebarProps = {
  collapsed: boolean
  mobileOpen: boolean
  user: AuthUser | null
  sessionPending: boolean
  apiOnline: boolean | undefined
  apiPending: boolean
  onToggleCollapsed: () => void
  onCloseMobile: () => void
  onNewAnalysis: () => void
}

function NavLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const Icon = item.icon
  const className = cn(styles.navItem, item.active && styles.navItemActive)
  const content = <><Icon aria-hidden="true" /><span className={styles.navLabel}>{item.label}</span></>
  if (item.external) return <a href={item.href} target="_blank" rel="noreferrer" className={className} title={collapsed ? item.label : undefined}>{content}</a>
  return <Link href={item.href} className={className} aria-current={item.active ? "page" : undefined} title={collapsed ? item.label : undefined}>{content}</Link>
}

export function WorkspaceSidebar({ collapsed, mobileOpen, user, sessionPending, apiOnline, apiPending, onToggleCollapsed, onCloseMobile, onNewAnalysis }: WorkspaceSidebarProps) {
  const statusLabel = apiPending ? "Checking" : apiOnline ? "Online" : "Offline"
  const name = user ? user.name ?? user.full_name ?? user.email.split("@")[0] : null

  return (
    <>
      <div className={cn(styles.scrim, mobileOpen && styles.scrimVisible)} onClick={onCloseMobile} aria-hidden="true" />
      <aside className={cn(styles.sidebar, collapsed && styles.sidebarCollapsed, mobileOpen && styles.sidebarOpen)} aria-label="Workspace navigation">
        <div className={styles.sidebarTop}>
          <Link href="/" className={styles.sidebarBrand} aria-label="SeroDeep AI home">
            <span className={styles.brandMark}><AgentMark /></span>
            <span className={styles.brandText}>SeroDeep<span className={styles.brandAccent}> AI</span></span>
          </Link>
          <button type="button" className={cn(styles.iconButton, styles.desktopOnly)} onClick={onToggleCollapsed} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
          </button>
          <button type="button" className={cn(styles.iconButton, styles.mobileOnly)} onClick={onCloseMobile} aria-label="Close navigation">
            <X aria-hidden="true" />
          </button>
        </div>

        <button type="button" className={styles.newButton} onClick={onNewAnalysis} title={collapsed ? "New analysis" : undefined}>
          <span className={styles.newIcon}><Plus aria-hidden="true" /></span>
          <span className={styles.navLabel}>New analysis</span>
        </button>

        <nav className={styles.navGroup} aria-label="Pages">
          <span className={styles.navHeading}>Pages</span>
          {pages.map((item) => <NavLink key={item.href} item={item} collapsed={collapsed} />)}
        </nav>

        <nav className={styles.navGroup} aria-label="Resources">
          <span className={styles.navHeading}>Resources</span>
          {resources.map((item) => <NavLink key={item.href} item={item} collapsed={collapsed} />)}
        </nav>

        <div className={styles.sidebarSpacer} />

        <div className={styles.systemCard} aria-label="System status">
          <div className={styles.systemRow}>
            <span>API</span>
            <span className={styles.systemValue}><i className={cn(styles.dot, apiOnline ? styles.dotOn : apiPending ? styles.dotBusy : styles.dotOff)} />{statusLabel}</span>
          </div>
          <div className={styles.systemRow}><span>Engine</span><span className={styles.systemValue}>9 layers</span></div>
          <div className={styles.systemRow}><span>Loader</span><span className={styles.systemValue}>restricted</span></div>
        </div>

        {user ? (
          <Link href="/account" className={styles.userChip} title={collapsed ? user.email : undefined}>
            <span className={styles.avatar}>{(name ?? "S").slice(0, 1).toUpperCase()}</span>
            <span className={styles.userMeta}><strong>{name}</strong><small>{roleLabel(user.role)}</small></span>
          </Link>
        ) : (
          <Link href="/login" className={styles.userChip} title={collapsed ? "Sign in" : undefined}>
            <span className={styles.avatar}><LogIn aria-hidden="true" /></span>
            <span className={styles.userMeta}><strong>{sessionPending ? "Checking session" : "Sign in"}</strong><small>Secure access</small></span>
          </Link>
        )}
      </aside>
    </>
  )
}
