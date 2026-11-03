import Link from "next/link";
import Arrow from "@/components/arrow";
import Demo from "./demo";

const facts = ["Answers in your language", "Short by default", "No account needed"];

export default function Hero() {
  return (
    <section className="mx-auto grid w-full max-w-6xl items-center gap-14 px-6 pt-14 pb-20 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:pt-20 lg:pb-24">
      <div className="motion-safe:animate-rise">
        <p className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-xs font-medium text-muted">
          <span className="size-1.5 rounded-full bg-foreground" />
          Early preview
        </p>
        <h1 className="mt-8 text-[3.25rem] leading-[0.95] font-semibold tracking-tighter sm:text-7xl lg:text-[5.5rem]">
          Intelligence,
          <br />
          <span className="text-muted">refined.</span>
        </h1>
        <p className="mt-8 max-w-md text-lg leading-8 text-muted text-pretty">
          A.I. FARID is a personal AI assistant for coding, writing, learning and new ideas. Clear
          answers, without the noise.
        </p>
        <div className="mt-10 flex flex-wrap items-center gap-3">
          <Link
            href="/chat"
            className="group inline-flex h-12 items-center gap-3 rounded-full bg-foreground px-7 text-sm font-medium text-background transition-opacity hover:opacity-85"
          >
            Start Chatting
            <Arrow />
          </Link>
          <Link
            href="#capabilities"
            className="inline-flex h-12 items-center rounded-full border border-line px-6 text-sm font-medium transition-colors hover:bg-surface"
          >
            Explore capabilities
          </Link>
        </div>
        <ul className="mt-12 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-6 text-sm text-muted">
          {facts.map((fact) => (
            <li key={fact} className="flex items-center gap-2">
              <span className="h-px w-3 bg-muted" />
              {fact}
            </li>
          ))}
        </ul>
      </div>

      <div className="motion-safe:animate-rise motion-safe:[animation-delay:150ms]">
        <Demo />
      </div>
    </section>
  );
}
