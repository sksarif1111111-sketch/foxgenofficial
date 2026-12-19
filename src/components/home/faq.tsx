import * as Accordion from "@radix-ui/react-accordion";
import { Plus } from "@phosphor-icons/react/dist/ssr";
import type { ReactNode } from "react";

export type FaqItem = { q: string; a: ReactNode };

export function Faq({ items }: { items: FaqItem[] }) {
  return (
    <Accordion.Root type="single" collapsible className="divide-y divide-border rounded-lg border border-border bg-card">
      {items.map((item, i) => (
        <Accordion.Item key={item.q} value={`q${i}`} className="group">
          <Accordion.Header asChild>
            <h3>
              <Accordion.Trigger className="caption-3 flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left leading-4 transition duration-300 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                <span className="min-w-0">{item.q}</span>
                <Plus size={14} className="shrink-0 text-muted-foreground transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-data-[state=open]:rotate-45" />
              </Accordion.Trigger>
            </h3>
          </Accordion.Header>
          <Accordion.Content className="overflow-hidden">
            <div className="caption-3 px-3 pb-3 leading-5 text-muted-foreground">{item.a}</div>
          </Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}
