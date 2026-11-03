import Link from "next/link";
import type { ReactNode } from "react";
import Arrow from "@/components/arrow";

type Capability = {
  title: string;
  text: string;
  example: string;
  visual: ReactNode;
  className: string;
};

const capabilities: Capability[] = [
  {
    title: "Coding",
    text: "Understand code, track down bugs and write clean functions in the language you work in.",
    example: "Why does this loop never stop?",
    visual: <CodeVisual />,
    className: "md:col-span-2",
  },
  {
    title: "Writing",
    text: "Draft emails, rewrite text and find the right tone in Dutch, English or your own language.",
    example: "Make this email more formal.",
    visual: <WritingVisual />,
    className: "",
  },
  {
    title: "Learning",
    text: "Difficult topics explained step by step, at exactly the level you need.",
    example: "Explain photosynthesis simply.",
    visual: <LearningVisual />,
    className: "",
  },
  {
    title: "Ideas",
    text: "Brainstorm names, plans and new angles whenever you feel stuck.",
    example: "Give me five names for a coffee bar.",
    visual: <IdeasVisual />,
    className: "md:col-span-2",
  },
];

export default function Capabilities() {
  return (
    <section id="capabilities" className="scroll-mt-20 border-t border-line">
      <div className="mx-auto w-full max-w-6xl px-6 py-24">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-medium tracking-[0.3em] text-muted uppercase">Capabilities</p>
            <h2 className="mt-4 max-w-xl text-4xl font-semibold tracking-tighter text-balance sm:text-5xl">
              One assistant. <span className="text-muted">Four strengths.</span>
            </h2>
          </div>
          <p className="max-w-sm leading-7 text-muted">
            Pick a card to open the chat with an example question. Edit it or send it as it is.
          </p>
        </div>

        <ul className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {capabilities.map((item) => (
            <li key={item.title} className={item.className}>
              <Link
                href={{ pathname: "/chat", query: { q: item.example } }}
                className="group flex h-full flex-col rounded-3xl border border-line p-6 transition-colors duration-300 hover:border-muted/50 hover:bg-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground sm:p-7"
              >
                <div aria-hidden className="flex min-h-36 items-center">
                  {item.visual}
                </div>
                <h3 className="mt-6 text-xl font-semibold tracking-tight">{item.title}</h3>
                <p className="mt-2 max-w-md flex-1 text-sm leading-6 text-muted">{item.text}</p>
                <p className="mt-6 flex items-center justify-between gap-4 border-t border-line pt-4 text-sm">
                  <span className="text-muted">
                    Try <span className="text-foreground">“{item.example}”</span>
                  </span>
                  <Arrow />
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function CodeVisual() {
  return (
    <div className="w-full overflow-hidden rounded-2xl border border-line bg-background font-mono text-xs leading-6 sm:text-[13px]">
      <div className="flex gap-1.5 border-b border-line px-4 py-2.5">
        <span className="size-2 rounded-full bg-line" />
        <span className="size-2 rounded-full bg-line" />
        <span className="size-2 rounded-full bg-line" />
      </div>
      <div className="px-4 py-3 text-muted">
        <p>
          <span className="text-foreground">for</span> (let i = 0; i &lt; items.length;{" "}
          <span className="rounded bg-foreground px-1 whitespace-nowrap text-background">i--</span>) {"{"}
        </p>
        <p className="pl-4">total += items[i].price;</p>
        <p>{"}"}</p>
        <p className="mt-1 truncate text-foreground">→ Use i++ so the loop reaches the end.</p>
      </div>
    </div>
  );
}

function WritingVisual() {
  return (
    <div className="w-full space-y-3 text-sm leading-6">
      <p className="text-muted line-through decoration-muted/60">hey, can&apos;t make it tomorrow</p>
      <p className="rounded-2xl border border-line bg-background px-4 py-3">
        Unfortunately, I won&apos;t be able to attend tomorrow&apos;s meeting.
      </p>
    </div>
  );
}

function LearningVisual() {
  return (
    <ol className="relative w-full space-y-3 text-sm">
      <span className="absolute top-3 bottom-3 left-3 w-px bg-line" />
      {["The core idea", "A clear example", "Check yourself"].map((step, index) => (
        <li key={step} className="relative flex items-center gap-3">
          <span
            className={`flex size-6 items-center justify-center rounded-full border text-[11px] tabular-nums ${
              index === 1 ? "border-foreground bg-foreground text-background" : "border-line bg-background text-muted"
            }`}
          >
            {index + 1}
          </span>
          <span className={index === 1 ? "text-foreground" : "text-muted"}>{step}</span>
        </li>
      ))}
    </ol>
  );
}

function IdeasVisual() {
  const ideas = ["Slow Pour", "Common Ground", "Northside Roast", "Morning Ritual", "Small Batch", "Second Cup"];
  return (
    <div className="flex flex-wrap gap-2">
      {ideas.map((idea, index) => (
        <span
          key={idea}
          className={`rounded-full border px-4 py-2 text-sm transition-colors duration-300 ${
            index === 1
              ? "border-foreground bg-foreground text-background"
              : "border-line bg-background text-muted group-hover:text-foreground"
          }`}
        >
          {idea}
        </span>
      ))}
    </div>
  );
}
