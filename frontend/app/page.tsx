import Link from "next/link";
import Brand from "@/components/brand";
import SettingsDialog from "@/components/settings-dialog";
import Capabilities from "@/components/home/capabilities";
import Hero from "@/components/home/hero";
import Invite from "@/components/home/invite";

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 border-b border-line bg-background/80 backdrop-blur">
        <nav className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
          <Brand />
          <div className="flex items-center gap-6">
            <Link
              href="#capabilities"
              className="hidden text-sm text-muted transition-colors hover:text-foreground sm:block"
            >
              Capabilities
            </Link>
            <Link
              href="/chat"
              className="rounded-full bg-foreground px-4 py-1.5 text-sm font-medium text-background transition-opacity hover:opacity-85"
            >
              Start Chatting
            </Link>
          </div>
        </nav>
      </header>

      <main className="flex-1">
        <Hero />
        <Capabilities />
        <Invite />
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
          <Brand />
          <nav className="flex gap-6 text-sm text-muted">
            <Link href="/chat" className="transition-colors hover:text-foreground">
              Chat
            </Link>
            <Link href="#capabilities" className="transition-colors hover:text-foreground">
              Capabilities
            </Link>
          </nav>
          <SettingsDialog />
          <p className="text-sm text-muted">© A.I. FARID</p>
        </div>
      </footer>
    </div>
  );
}
