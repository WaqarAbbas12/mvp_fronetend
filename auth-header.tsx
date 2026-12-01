"use client"

import Link from "next/link"
import { AgentMark } from "@/components/serodeep-landing"
import styles from "./auth-pages.module.css"

export function AuthHeader() {
  return (
    <header className={styles.navbar}>
      <Link className={styles.brand} href="/" aria-label="SeroDeep AI home">
        <AgentMark />
        <span>SeroDeep <b>AI</b></span>
      </Link>
      <nav className={styles.navLinks} aria-label="Main navigation">
        <Link href="/">Product</Link>
        <Link href="/account">Workspace</Link>
      </nav>
      <Link className={styles.navCta} href="/login">Sign in</Link>
    </header>
  )
}
