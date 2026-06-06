import { useRouter, useRouterState } from "@tanstack/react-router";
import { useCallback } from "react";

/**
 * Hash-controlled tab value. Reads location.hash; writing updates the hash
 * without scrolling. Falls back to `defaultValue` when hash is empty.
 */
export function useHashTab(defaultValue: string) {
  const router = useRouter();
  const hash = useRouterState({ select: (s) => s.location.hash });
  const value = hash && hash.length > 0 ? hash : defaultValue;

  const onValueChange = useCallback(
    (next: string) => {
      router.navigate({
        to: ".",
        hash: next,
        replace: true,
        resetScroll: false,
      });
    },
    [router],
  );

  return { value, onValueChange };
}
