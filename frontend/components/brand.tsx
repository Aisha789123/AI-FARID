import Image from "next/image";
import Link from "next/link";

export default function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <Image
        src="/logo-mark.png"
        alt=""
        width={349}
        height={344}
        className="h-6 w-auto invert-(--logo-invert)"
      />
      <span className="text-sm font-semibold tracking-[0.18em]">A.I. FARID</span>
    </Link>
  );
}
