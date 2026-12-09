import { PlaceholderPage } from "@/components/ui/placeholder-page";

export const metadata = {
  title: "Players",
};

export default function PlayersPage() {
  return (
    <PlaceholderPage
      title="Players"
      description="Search rostered players and free agents"
      phaseNote="Player search, filters, and the free-agent bid helper come after sync and the rules engine."
    />
  );
}
