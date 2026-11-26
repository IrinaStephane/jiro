import Link from "next/link";
import { Footer, Header } from "@/components/chrome";

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-[88rem] px-5 pt-24 sm:px-8">
        <p className="eyebrow text-muted">Erreur 404</p>
        <h1 className="mt-4 max-w-2xl text-5xl font-semibold tracking-tight text-balance">
          Cette page est dans le noir.
        </h1>
        <Link href="/" className="mt-8 inline-block rounded-full bg-ink px-6 py-3.5 font-semibold text-paper">
          Revenir à la carte
        </Link>
      </main>
      <Footer />
    </>
  );
}
