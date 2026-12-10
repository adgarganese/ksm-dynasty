import Link from "next/link";

import type { RulesDocumentModel } from "@/lib/league/rules-copy";

export function RulesDocument({
  model,
  showCommissionerLink = false,
}: {
  model: RulesDocumentModel;
  showCommissionerLink?: boolean;
}) {
  return (
    <article className="space-y-8">
      <header className="space-y-3">
        <p className="text-muted-foreground text-sm leading-relaxed">
          {model.updatedHint}
        </p>
        {showCommissionerLink ? (
          <p className="text-sm">
            <Link
              href="/commissioner/settings"
              className="text-primary font-medium underline-offset-4 hover:underline focus-visible:ring-ring rounded-sm focus-visible:ring-2 focus-visible:outline-none"
            >
              Edit league settings
            </Link>
          </p>
        ) : null}
        <nav aria-label="Rules sections">
          <ul className="flex flex-wrap gap-x-3 gap-y-2 text-sm">
            {model.sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="text-primary underline-offset-4 hover:underline focus-visible:ring-ring rounded-sm focus-visible:ring-2 focus-visible:outline-none"
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      {model.sections.map((section) => (
        <section
          key={section.id}
          id={section.id}
          className="border-border bg-card scroll-mt-20 space-y-3 rounded-xl border p-5 md:p-6"
          aria-labelledby={`${section.id}-heading`}
        >
          <h2
            id={`${section.id}-heading`}
            className="text-base font-semibold tracking-tight md:text-lg"
          >
            {section.title}
          </h2>
          {section.paragraphs.map((paragraph) => (
            <p
              key={paragraph.slice(0, 48)}
              className="text-foreground/90 text-sm leading-relaxed md:text-[0.95rem]"
            >
              {paragraph}
            </p>
          ))}
          {section.bullets?.length ? (
            <ul className="text-foreground/90 list-disc space-y-2 pl-5 text-sm leading-relaxed md:text-[0.95rem]">
              {section.bullets.map((bullet) => (
                <li key={bullet.slice(0, 48)}>{bullet}</li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}
    </article>
  );
}
