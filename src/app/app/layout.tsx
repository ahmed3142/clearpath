import { AppHeader } from "@/components/app/AppHeader";
import { DemoProvider } from "@/lib/demo-store";
import { LiveDeclarationProvider } from "@/lib/live-declaration";

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <DemoProvider>
      <LiveDeclarationProvider>
        <AppHeader />
        {children}
      </LiveDeclarationProvider>
    </DemoProvider>
  );
}
