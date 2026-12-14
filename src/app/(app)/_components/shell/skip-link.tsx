/** First focusable element in the shell (design §8.2): visible only on focus. */
export function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:inline-flex focus:h-8 focus:items-center focus:rounded-sm focus:border focus:border-primary focus:bg-surface focus:px-3 focus:text-sm focus:text-ink"
    >
      Lewati ke konten
    </a>
  );
}
