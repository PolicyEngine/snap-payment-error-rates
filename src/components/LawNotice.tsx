const SECTION_4102 =
  "https://www.govinfo.gov/content/pkg/BILLS-119hr11270enr/pdf/BILLS-119hr11270enr.pdf#page=123";

/** Dated notice shown until the pages use the schedule in H.R. 11270, section 4102. */
export function LawNotice() {
  return (
    <p
      role="note"
      className="rounded-[6px] border border-[var(--border)] bg-[var(--card)] px-5 py-4 text-sm leading-6 text-[var(--foreground)]"
    >
      <strong>December 23, 2026:</strong> The{" "}
      <a
        href={SECTION_4102}
        className="font-semibold text-[var(--primary)] underline decoration-[var(--color-gray-400)] underline-offset-2 hover:text-[var(--color-teal-700)]"
      >
        farm bill signed today
      </a>{" "}
      moves the start of states&apos; share of SNAP benefit costs from fiscal
      year 2028 to fiscal year 2030, which begins October 1, 2029. This page
      still shows the earlier schedule. We&apos;re updating it.
    </p>
  );
}
