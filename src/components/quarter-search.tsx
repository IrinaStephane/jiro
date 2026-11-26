"use client";

import { useId, useState } from "react";
import { QUARTERS } from "@/lib/quarters";

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** Find a quarter by typing its name. */
export function QuarterSearch({ onSelect }: { onSelect: (slug: string) => void }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const needle = fold(query);
  const matches = needle
    ? QUARTERS.filter((quarter) => fold(quarter.name).includes(needle)).slice(0, 6)
    : [];
  const open = matches.length > 0;

  const choose = (slug: string) => {
    onSelect(slug);
    setQuery("");
    setActive(0);
  };

  return (
    <div className="relative">
      <label htmlFor={`${listId}-input`} className="sr-only">
        Chercher un quartier
      </label>
      <input
        id={`${listId}-input`}
        type="search"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open ? `${listId}-${matches[Math.min(active, matches.length - 1)].slug}` : undefined}
        autoComplete="off"
        placeholder="Chercher mon quartier : Isotry, 67 Ha, Ivandry…"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={(event) => {
          if (!open) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((index) => (index + 1) % matches.length);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => (index - 1 + matches.length) % matches.length);
          } else if (event.key === "Enter") {
            event.preventDefault();
            choose(matches[Math.min(active, matches.length - 1)].slug);
          } else if (event.key === "Escape") {
            setQuery("");
          }
        }}
        className="w-full rounded-full border border-line bg-transparent px-5 py-3.5 text-base placeholder:text-muted focus:border-ink focus:outline-none"
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-3xl border border-line bg-paper p-1.5 shadow-[0_18px_50px_-18px_rgb(23_19_14/0.45)]"
        >
          {matches.map((quarter, index) => (
            <li
              key={quarter.slug}
              id={`${listId}-${quarter.slug}`}
              role="option"
              aria-selected={index === active}
              onMouseEnter={() => setActive(index)}
              onMouseDown={(event) => {
                event.preventDefault();
                choose(quarter.slug);
              }}
              className={`flex cursor-pointer items-center justify-between rounded-2xl px-4 py-2.5 ${
                index === active ? "bg-paper-2" : ""
              }`}
            >
              <span className="font-medium">{quarter.name}</span>
              <span className="eyebrow text-muted">{quarter.zone}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
