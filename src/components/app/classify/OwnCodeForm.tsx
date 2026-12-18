"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { normaliseHsCode } from "@/lib/api/hs";
import { errorMessage } from "@/lib/live-status";

type Props = {
  lineNo: number;
  /** Looks an 8-digit code up and adds it to the line's choices. Rejects with why it could not. */
  onCheck(code: string, signal: AbortSignal): Promise<void>;
};

/** For when none of the suggestions fits: the agent types a code and it is checked in the tariff. */
export function OwnCodeForm({ lineNo, onCheck }: Props) {
  const inputId = useId();
  const hintId = useId();
  const [typed, setTyped] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string>();
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  function change(value: string) {
    // An answer about the earlier text would be stale.
    request.current?.abort();
    setTyped(value);
    setChecking(false);
    setError(undefined);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const code = normaliseHsCode(typed);
    if (!code) {
      setError("Enter all 8 digits, such as 8517.62.30.");
      return;
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setChecking(true);
    setError(undefined);
    try {
      await onCheck(code, controller.signal);
      if (controller.signal.aborted) return;
      setTyped("");
      setChecking(false);
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(errorMessage(e));
      setChecking(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="mt-3 flex flex-col gap-1.5 border-t border-rule pt-3">
      <label htmlFor={inputId} className="text-sm text-ink">
        None of these fits? Enter an 8-digit code
        <span className="sr-only"> for line {lineNo}</span>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="8517.62.30"
          value={typed}
          onChange={(e) => change(e.target.value)}
          aria-invalid={error !== undefined}
          aria-describedby={hintId}
          className="h-11 w-36 rounded-control border border-rule-strong bg-card px-3 text-base text-ink placeholder:text-ink-3 sm:h-9 sm:text-sm"
        />
        <Button type="submit" variant="secondary" disabled={checking || typed.trim() === ""}>
          {checking ? "Checking…" : "Check code"}
        </Button>
      </div>
      <p id={hintId} role="alert" className="text-sm text-ink empty:hidden">
        {error}
      </p>
    </form>
  );
}
