import { useCallback } from "react";
import { useStore } from "../store";
import { translate, type Key, type T, type Vars } from ".";

export function useT(): T {
  const lang = useStore((s) => s.lang);
  return useCallback((key: Key, vars?: Vars) => translate(lang, key, vars), [lang]);
}
