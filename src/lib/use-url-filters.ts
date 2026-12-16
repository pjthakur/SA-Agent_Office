"use client";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Filters live in the address, so links and the back button keep them.
 * Pass a constant list: its order is the order the values are stored in.
 */
export function useUrlFilters<Key extends string>(keys: readonly Key[]) {
  const params = useSearchParams();
  const fromUrl = keys.map((key) => params.get(key) ?? "").join("\n");
  const written = useRef(fromUrl);
  const [values, setValues] = useState(fromUrl);
  useEffect(() => {
    if (fromUrl === written.current) return;
    written.current = fromUrl;
    setValues(fromUrl);
  }, [fromUrl]);
  const parts = values.split("\n");
  const filters = Object.fromEntries(
    keys.map((key, i) => [key, parts[i] ?? ""]),
  ) as Record<Key, string>;
  const search = new URLSearchParams(
    keys.filter((key) => filters[key]).map((key) => [key, filters[key]]),
  ).toString();
  function update(next: Partial<Record<Key, string>>) {
    const merged = { ...filters, ...next };
    const url = new URL(window.location.href);
    for (const key of keys)
      if (merged[key]) url.searchParams.set(key, merged[key]);
      else url.searchParams.delete(key);
    const joined = keys.map((key) => merged[key]).join("\n");
    written.current = joined;
    setValues(joined);
    window.history.replaceState(null, "", url);
  }
  return { filters, search, update };
}
