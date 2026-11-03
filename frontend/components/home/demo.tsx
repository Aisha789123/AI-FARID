"use client";

import Link from "next/link";
import { useState } from "react";
import Arrow from "@/components/arrow";
import Mark from "@/components/mark";

const examples = [
  {
    question: "Explain recursion in one sentence.",
    answer:
      "Recursion is when a function solves a problem by calling itself on a smaller version of that same problem.",
  },
  {
    question: "Schrijf een korte afmelding voor een vergadering.",
    answer:
      "Hoi Sanne, helaas kan ik morgen niet bij het overleg zijn. Wil je me de notulen sturen? Alvast bedankt!",
  },
  {
    question: "Wat is het verschil tussen weer en klimaat?",
    answer:
      "Weer is hoe de atmosfeer zich nu gedraagt. Klimaat is het gemiddelde weer over een lange periode, meestal dertig jaar.",
  },
];

export default function Demo() {
  const [active, setActive] = useState(0);
  const example = examples[active];

  return (
    <div className="overflow-hidden rounded-[2rem] border border-line bg-panel shadow-2xl shadow-black/5">
      <div className="relative h-44 border-b border-line sm:h-52">
        <div className="grid-lines absolute inset-0" />
        <svg viewBox="0 0 480 208" preserveAspectRatio="none" fill="none" aria-hidden className="absolute inset-0 size-full text-line">
          {/* Hairlines at the angle of the F's diagonal stroke. */}
          <path d="M150 230L330 -20M210 230L390 -20M270 230L450 -20" stroke="currentColor" />
        </svg>
        <Mark className="absolute top-1/2 left-1/2 w-20 -translate-x-1/2 -translate-y-1/2 sm:w-24" />
        <span className="absolute top-5 left-6 text-[11px] font-medium tracking-[0.25em] text-muted uppercase">
          A.I. FARID
        </span>
        <span className="absolute top-4 right-5 rounded-full border border-line bg-background px-2.5 py-0.5 text-[11px] text-muted">
          Demo
        </span>
      </div>

      <div className="p-5 sm:p-6">
        <p className="text-xs font-medium tracking-[0.2em] text-muted uppercase">Try a question</p>
        <div className="mt-3 flex flex-col gap-1">
          {examples.map((item, index) => (
            <button
              key={item.question}
              type="button"
              onClick={() => setActive(index)}
              aria-pressed={index === active}
              className={`rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors ${
                index === active
                  ? "border-line bg-background text-foreground"
                  : "border-transparent text-muted hover:text-foreground"
              }`}
            >
              {item.question}
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-2xl border border-line bg-background p-4" aria-live="polite">
          <p className="flex items-center gap-2 text-[11px] font-medium tracking-[0.2em] text-muted uppercase">
            <Mark className="size-3 text-foreground" />
            Example answer
          </p>
          <p key={active} className="mt-2.5 min-h-18 text-sm leading-6 motion-safe:animate-fade">
            {example.answer}
          </p>
        </div>

        <Link
          href={{ pathname: "/chat", query: { q: example.question } }}
          className="group mt-4 flex h-11 items-center justify-between rounded-full bg-foreground px-5 text-sm font-medium text-background transition-opacity hover:opacity-85"
        >
          Ask this in the chat
          <Arrow />
        </Link>
      </div>
    </div>
  );
}
