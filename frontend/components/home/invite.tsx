import Link from "next/link";
import Arrow from "@/components/arrow";
import Mark from "@/components/mark";

export default function Invite() {
  return (
    <section className="mx-auto w-full max-w-6xl px-6 pb-24">
      <div className="relative overflow-hidden rounded-[2rem] bg-foreground px-8 py-16 text-background sm:px-14 sm:py-24">
        <Mark className="absolute -right-12 -bottom-20 w-80 opacity-10 sm:w-[28rem]" />
        <div className="relative max-w-2xl">
          <p className="text-xs font-medium tracking-[0.3em] uppercase opacity-60">Start today</p>
          <h2 className="mt-5 text-4xl leading-[1.02] font-semibold tracking-tighter text-balance sm:text-6xl">
            Clarity is one question away.
          </h2>
          <p className="mt-6 max-w-md leading-7 opacity-70">
            No setup, no account. Open the chat and ask what is on your mind.
          </p>
          <Link
            href="/chat"
            className="group mt-10 inline-flex h-12 items-center gap-3 rounded-full bg-background px-7 text-sm font-medium text-foreground transition-opacity hover:opacity-90"
          >
            Open the chat
            <Arrow />
          </Link>
        </div>
      </div>
    </section>
  );
}
