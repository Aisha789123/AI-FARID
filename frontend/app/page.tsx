import Link from "next/link";
import Brand from "@/components/brand";

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line">
        <nav className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
          <Brand />
          <Link
            href="/chat"
            className="rounded-full border border-line px-4 py-1.5 text-sm font-medium transition-colors hover:bg-surface"
          >
            Open Chat
          </Link>
        </nav>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
        <p className="flex items-center gap-4 text-xs font-medium tracking-[0.22em] text-muted uppercase sm:tracking-[0.3em]">
          <span className="hidden h-px w-8 bg-line sm:block" />
          Your intelligent AI assistant
          <span className="hidden h-px w-8 bg-line sm:block" />
        </p>
        <h1 className="mt-8 max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
          Clear answers. Thoughtful help.
        </h1>
        <p className="mt-6 max-w-xl text-base leading-7 text-muted text-pretty sm:text-lg">
          A.I. FARID helps you think, write and solve problems — with calm, precise answers
          whenever you need them.
        </p>
        <Link
          href="/chat"
          className="mt-10 inline-flex h-12 items-center gap-3 rounded-full bg-foreground px-7 text-sm font-medium text-background transition-opacity hover:opacity-85"
        >
          Start Chatting
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-4">
            <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
      </main>
    </div>
  );
}
