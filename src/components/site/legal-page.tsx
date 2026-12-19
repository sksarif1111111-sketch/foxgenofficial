import { Children, cloneElement, isValidElement, type ReactNode } from "react";
import { SiteNav } from "@/components/site/site-nav";
import { SiteFooter } from "@/components/site/site-footer";

// Link to existing section headings without duplicating or editing the policy text.
const anchors = new Map([
  ["Orders and payment", "payments"],
  ["Delivery", "delivery"],
  ["Refunds and cancellations", "refunds"],
]);

function linkSection(child: ReactNode) {
  if (!isValidElement<{ id?: string; children?: ReactNode }>(child) || child.type !== "section" || child.props.id) return child;
  const [heading] = Children.toArray(child.props.children);
  if (!isValidElement<{ children?: ReactNode }>(heading) || heading.type !== "h2") return child;
  const title = heading.props.children;
  const id = typeof title === "string" ? anchors.get(title) : undefined;
  return id ? cloneElement(child, { id }) : child;
}

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav />
      <main id="main" className="container-page py-12 sm:py-16">
        <article className="mx-auto max-w-2xl">
          <h1 className="heading-4 sm:heading-3">{title}</h1>
          <p className="caption-5 mt-3 text-muted-foreground">Last updated {updated}</p>
          <div className="mt-10 space-y-8 [&_section]:scroll-mt-32 [&_h2]:heading-6 [&_li]:body-3 [&_li]:text-muted-foreground [&_p]:body-3 [&_p]:mt-3 [&_p]:text-muted-foreground [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6">
            {Children.map(children, linkSection)}
          </div>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
