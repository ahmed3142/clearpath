import { AppHeader } from "@/components/app/AppHeader";
import { DemoProvider } from "@/lib/demo-store";

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <DemoProvider>
      <AppHeader />
      {children}
    </DemoProvider>
  );
}
