import { DeclarationShell } from "@/components/app/DeclarationShell";

export default function DeclarationLayout({ children }: LayoutProps<"/app/declaration">) {
  return <DeclarationShell>{children}</DeclarationShell>;
}
