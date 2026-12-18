import { AppHeader } from "@/components/app/AppHeader";
import { HideStoredSample } from "@/components/app/HideStoredSample";
import { DemoProvider } from "@/lib/demo-store";
import { LiveDeclarationProvider } from "@/lib/live-declaration";
import { LiveSuggestionsProvider } from "@/lib/live-suggestions";

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <DemoProvider>
      <HideStoredSample />
      <LiveSuggestionsProvider>
        <LiveDeclarationProvider>
          <AppHeader />
          {children}
        </LiveDeclarationProvider>
      </LiveSuggestionsProvider>
    </DemoProvider>
  );
}
