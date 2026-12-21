"use client";

import { useDemo } from "@/lib/demo-store";
import { consignment, lineItems } from "@/lib/sample-data";
import { withoutSampleMark } from "./queue/text";

/** One line above the steps: which declaration this is. Empty until there is one. */
export function DeclarationLine() {
  const { declaration, done } = useDemo();
  if (declaration.kind === "sample" && !done.upload) return null;
  const { importerName, vessel } = declaration.kind === "upload" ? declaration.upload.details : { importerName: "", vessel: "" };
  const count = declaration.lines.length;
  return (
    <p className="mb-3 text-sm break-words text-ink-2">
      <span className="font-medium text-ink">{declaration.id}</span>
      {declaration.kind === "sample" ? (
        <>
          {" "}
          · {withoutSampleMark(consignment.importer.name)} · {lineItems.length} lines ·{" "}
          {withoutSampleMark(consignment.transport.vessel)}
        </>
      ) : (
        [importerName.trim(), `${count} ${count === 1 ? "line" : "lines"}`, vessel.trim()]
          .filter(Boolean)
          .map((part) => ` · ${part}`)
      )}
    </p>
  );
}
