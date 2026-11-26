import Link from "next/link";

export function Header() {
  return (
    <header className="mx-auto flex max-w-[88rem] items-center justify-between px-5 py-5 sm:px-8">
      <Link href="/" className="flex items-center gap-2.5 text-xl font-bold tracking-tight">
        <span aria-hidden className="grid size-7 place-items-center rounded-lg bg-plate">
          <span className="size-3 rounded-full bg-amber" />
        </span>
        Jiro
      </Link>
      <nav className="flex items-center gap-1 text-sm font-medium">
        <Link href="/#fonctionnement" className="rounded-full px-3.5 py-2 hover:bg-paper-2">
          Comment ça marche
        </Link>
        <Link href="/#api" className="rounded-full px-3.5 py-2 hover:bg-paper-2">
          API
        </Link>
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mx-auto mt-28 max-w-[88rem] px-5 pb-10 sm:px-8">
      <div className="flex flex-col gap-6 border-t border-line pt-8 text-sm text-muted md:flex-row md:items-end md:justify-between">
        <p className="max-w-xl">
          Jiro (« lumière, courant » en malgache) est un projet de démonstration. En mode démo, les coupures affichées sont
          simulées et ne décrivent pas le réseau réel. Jiro n’est pas affilié à la JIRAMA.
        </p>
        <p>
          Conçu et développé par{" "}
          <a
            href="https://irina.is-a.dev"
            className="font-medium text-ink underline decoration-line decoration-2 underline-offset-4 hover:decoration-ink"
          >
            Irina Stéphane Rakotoarison
          </a>
        </p>
      </div>
    </footer>
  );
}
