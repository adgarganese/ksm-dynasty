import { AppHeader } from "@/components/layout/app-header";
import { Badge } from "@/components/ui/badge";
import { formatDollarsFromCents } from "@/lib/format";

export default function DashboardPage() {
  const sampleCap = formatDollarsFromCents(35000_00);

  return (
    <>
      <AppHeader
        title="Dashboard"
        description="League cap overview (shell only)"
      />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-6">
        <section className="border-border from-primary/10 via-background to-background relative overflow-hidden rounded-xl border bg-gradient-to-br p-5 md:p-7">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge>Phase 1</Badge>
            <Badge variant="secondary">Scaffold ready</Badge>
          </div>
          <h2 className="mb-2 text-2xl font-semibold tracking-tight md:text-3xl">
            Kon Su Ming Dynasty
          </h2>
          <p className="text-muted-foreground max-w-2xl text-sm leading-relaxed md:text-base">
            Salary-cap companion for our Sleeper league. This shell confirms the
            app layout, theme, and navigation. Cap tables, sync, and auth land
            in later phases.
          </p>
          <p className="text-muted-foreground mt-4 text-sm">
            Hard cap (placeholder):{" "}
            <span
              className="text-foreground font-medium tabular-nums"
              data-money
            >
              {sampleCap}
            </span>
          </p>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="border-border bg-card rounded-xl border p-4">
            <p className="text-muted-foreground mb-1 text-xs font-medium tracking-wide uppercase">
              Cap space color
            </p>
            <p className="text-cap-space flex items-center gap-2 text-sm font-medium tabular-nums">
              <span
                className="bg-cap-space inline-block size-2 rounded-full"
                aria-hidden="true"
              />
              Compliant / room under the cap
            </p>
          </div>
          <div className="border-border bg-card rounded-xl border p-4">
            <p className="text-muted-foreground mb-1 text-xs font-medium tracking-wide uppercase">
              Near / over
            </p>
            <div className="space-y-2 text-sm font-medium">
              <p className="text-cap-near flex items-center gap-2 tabular-nums">
                <span
                  className="bg-cap-near inline-block size-2 rounded-full"
                  aria-hidden="true"
                />
                Near cap (under $15 space)
              </p>
              <p className="text-cap-over flex items-center gap-2 tabular-nums">
                <span
                  className="bg-cap-over inline-block size-2 rounded-full"
                  aria-hidden="true"
                />
                Over the cap
              </p>
            </div>
          </div>
        </section>

        <section className="border-border bg-card rounded-xl border p-5">
          <h3 className="mb-2 text-sm font-semibold">What works now</h3>
          <ul className="text-muted-foreground list-inside list-disc space-y-1 text-sm">
            <li>Desktop sidebar and mobile bottom tabs</li>
            <li>Light / dark theme (system default + toggle)</li>
            <li>Deep emerald accent on slate / charcoal</li>
            <li>Geist typography with tabular numerals for money</li>
          </ul>
        </section>
      </main>
    </>
  );
}
