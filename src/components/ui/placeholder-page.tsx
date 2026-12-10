import { AppHeader } from "@/components/layout/app-header";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

type PlaceholderPageProps = {
  title: string;
  description: string;
  phaseNote?: string;
};

export function PlaceholderPage({
  title,
  description,
  phaseNote = "Coming in a later build phase. Navigation and theme are live now.",
}: PlaceholderPageProps) {
  return (
    <>
      <AppHeader title={title} description={description} />
      <main id="main-content" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-6">
        <section className="border-border bg-card rounded-xl border p-5 md:p-6">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Badge variant="secondary">Phase 1 shell</Badge>
            <Badge variant="outline">Placeholder</Badge>
          </div>
          <h2 className="mb-2 text-xl font-semibold tracking-tight">{title}</h2>
          <p className="text-muted-foreground max-w-2xl text-sm leading-relaxed md:text-base">
            {phaseNote}
          </p>
        </section>

        <section
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          aria-hidden="true"
        >
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="border-border bg-card space-y-3 rounded-xl border p-4"
            >
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-8 w-2/3" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          ))}
        </section>
      </main>
    </>
  );
}
