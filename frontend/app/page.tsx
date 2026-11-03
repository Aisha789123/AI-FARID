import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
      <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">
        A.I. FARID
      </h1>
      <p className="mt-4 max-w-md text-lg text-zinc-600 sm:text-xl dark:text-zinc-400">
        Your intelligent AI assistant.
      </p>
      <Link
        href="/chat"
        className="mt-10 rounded-full bg-zinc-900 px-8 py-3 text-sm font-medium text-white transition-colors hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300 dark:focus-visible:outline-zinc-100"
      >
        Start Chatting
      </Link>
    </main>
  );
}
