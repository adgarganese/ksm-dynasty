import { ThemeToggle } from "@/components/theme-toggle";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="from-background via-background to-primary/10 relative flex min-h-full flex-1 flex-col bg-gradient-to-br">
      <div className="flex items-center justify-between px-4 py-4 md:px-6">
        <p className="text-sm font-semibold tracking-tight">
          Kon Su Ming Dynasty
        </p>
        <ThemeToggle />
      </div>
      <div className="flex flex-1 items-center justify-center px-4 pb-10">
        {children}
      </div>
    </div>
  );
}
