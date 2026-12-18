"use client";
import Link from "next/link";
import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  ChartLineData01Icon,
  CustomerSupportIcon,
  Agreement01Icon,
  GiftIcon,
  HelpCircleIcon,
  JusticeScale01Icon,
  LegalDocument01Icon,
  PieChartIcon,
  RoboticIcon,
  Rocket01Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";
import { docMeta, LISTED_DOCS, type Block, type DocId, type DocSet, type Inline } from "@/lib/docs";
import { getLang, t } from "@/lib/i18n";
import { haptic, openExternal } from "@/lib/telegram";
import { Icon } from "@/components/ui/icon";
import { Card, FlowHeader, Page, SectionTitle } from "@/components/ui/primitives";

export const DOC_ICON: Record<DocId, IconSvgElement> = { "how-it-works": HelpCircleIcon, rules: JusticeScale01Icon, terms: LegalDocument01Icon, partners: Agreement01Icon };

// How it works & FAQ's topics, in the order of its sections (both languages share it; a docs test keeps them in step)
const HELP_ICONS = [Rocket01Icon, GiftIcon, Wallet01Icon, RoboticIcon, ChartLineData01Icon, PieChartIcon, CustomerSupportIcon];

/** A section written as `###` questions becomes a list of questions that open one at a time; anything before the first is its intro. */
function faqOf(blocks: Block[]) {
  if (!blocks.some((b) => b.kind === "h3")) return null;
  const intro: Block[] = [];
  const items: { q: Inline[]; a: Block[] }[] = [];
  for (const b of blocks) {
    if (b.kind === "h3") items.push({ q: b.content, a: [] });
    else (items.length ? items[items.length - 1].a : intro).push(b);
  }
  return { intro, items };
}

/** A section's icon, and the colour of the round chip it sits in (Tailwind classes; the app's green when left out). */
export type SectionIcon = { icon: IconSvgElement; tone?: string };

/**
 * A document as an in-app page: the title and lead on the hero card, each section in its own card, then the other documents.
 * The text follows the app's language (a language change re-renders every screen).
 */
export function DocView({ id, docs }: { id: DocId; docs: DocSet }) {
  const doc = docs[getLang()];
  const others = LISTED_DOCS.filter((d) => d.id !== id);
  const faq = doc.sections.some((s) => s.blocks.some((b) => b.kind === "h3"));
  return (
    <Page nav={false}>
      <FlowHeader title={t(docMeta(id).label)} />
      <DocArticle docs={docs} icon={DOC_ICON[id]} topics={faq} sectionIcons={faq ? HELP_ICONS.map((icon) => ({ icon })) : undefined} />

      <SectionTitle>{t("More to read")}</SectionTitle>
      <Card className="p-1.5">
        {others.map((d) => (
          <Link key={d.id} href={d.path} replace className="flex min-h-14 items-center gap-3 rounded-md px-2.5 py-2 active:bg-surface-raised">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-raised">
              <Icon icon={DOC_ICON[d.id]} size={18} />
            </span>
            <span className="flex-1 text-body-sm font-medium">{t(d.label)}</span>
            <Icon icon={ArrowRight01Icon} size={18} className="rtl:-scale-x-100 text-muted-foreground" />
          </Link>
        ))}
      </Card>
    </Page>
  );
}

/**
 * The body of a document: the hero card (icon, title, lead), then each section under its heading, in the app's language.
 * `topics` adds the section shortcuts under the title; `sectionIcons` puts an icon beside each heading, in section order.
 */
export function DocArticle({ docs, icon, topics, sectionIcons }: { docs: DocSet; icon: IconSvgElement; topics?: boolean; sectionIcons?: SectionIcon[] }) {
  const lang = getLang();
  const doc = docs[lang];
  return (
    <article lang={lang} dir={lang === "fa" ? "rtl" : "ltr"}>
      <Card hero className="mt-2 p-5">
        <span className="grid size-11 place-items-center rounded-full bg-white/12">
          <Icon icon={icon} size={22} />
        </span>
        <h1 className="mt-3 text-h1">{doc.title}</h1>
        {doc.lead.length > 0 && <div className="mt-2 flex flex-col gap-2 text-body-sm leading-7 text-white/85">{doc.lead.map((b, i) => <DocBlock key={i} b={b} hero />)}</div>}
      </Card>

      {/* a long guide gets its topics as shortcuts under the title */}
      {topics && (
        <nav aria-label={t("Topics")} className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] min-[390px]:-mx-5 min-[390px]:px-5">
          {doc.sections.map((s, n) => (
            <button
              key={s.heading}
              type="button"
              onClick={() => {
                haptic.tap();
                document.getElementById(`s${n}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-surface px-3.5 text-label font-semibold active:bg-surface-raised"
            >
              {sectionIcons?.[n] && <Icon icon={sectionIcons[n].icon} size={15} className="text-primary" />}
              {s.heading}
            </button>
          ))}
        </nav>
      )}

      {doc.sections.map((s, n) => {
        const f = faqOf(s.blocks);
        const si = sectionIcons?.[n];
        return (
          <section key={s.heading} id={`s${n}`} className="scroll-mt-4">
            <h2 className="mb-3 mt-8 flex items-center gap-2.5 px-1 text-h2">
              {si && (
                <span className={`grid size-8 shrink-0 place-items-center rounded-full ${si.tone ?? "bg-primary/12 text-primary"}`}>
                  <Icon icon={si.icon} size={17} />
                </span>
              )}
              {s.heading}
            </h2>
            {f ? (
              <Card className="px-4">
                {f.intro.length > 0 && (
                  <div className="flex flex-col gap-3 pt-4 text-body-sm leading-7 text-foreground/90">
                    {f.intro.map((b, i) => (
                      <DocBlock key={i} b={b} />
                    ))}
                  </div>
                )}
                <div className="divide-y divide-border">
                  {f.items.map((it, i) => (
                    <details key={i} className="group">
                      <summary className="flex min-h-13 cursor-pointer list-none items-center justify-between gap-3 py-3 text-body-sm font-semibold [&::-webkit-details-marker]:hidden">
                        <span className="min-w-0">
                          <Text parts={it.q} />
                        </span>
                        <Icon icon={ArrowDown01Icon} size={18} className="shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
                      </summary>
                      <div className="flex flex-col gap-3 pb-4 text-body-sm leading-7 text-foreground/85">
                        {it.a.map((b, j) => (
                          <DocBlock key={j} b={b} />
                        ))}
                      </div>
                    </details>
                  ))}
                </div>
              </Card>
            ) : (
              <Card className="flex flex-col gap-3 p-4 text-body-sm leading-7 text-foreground/90">
                {s.blocks.map((b, i) => (
                  <DocBlock key={i} b={b} />
                ))}
              </Card>
            )}
          </section>
        );
      })}
    </article>
  );
}

function DocBlock({ b, hero }: { b: Block; hero?: boolean }) {
  switch (b.kind) {
    case "p":
      return (
        <p>
          <Text parts={b.content} hero={hero} />
        </p>
      );
    case "h3":
      return (
        <h3 className="mt-1 text-body font-semibold">
          <Text parts={b.content} hero={hero} />
        </h3>
      );
    case "ul":
      return (
        <ul className="flex flex-col gap-2.5">
          {b.items.map((item, i) => (
            <li key={i} className="flex gap-2.5">
              <span aria-hidden className="mt-2.75 size-1.5 shrink-0 rounded-full bg-primary" />
              <span className="min-w-0">
                <Text parts={item} hero={hero} />
              </span>
            </li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol className="flex flex-col gap-3">
          {b.items.map((item, i) => (
            <li key={i} className="flex gap-3">
              <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary/12 text-caption font-bold text-primary tabular-nums">{i + 1}</span>
              <span className="min-w-0">
                <Text parts={item} hero={hero} />
              </span>
            </li>
          ))}
        </ol>
      );
    case "table":
      return (
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full border-collapse text-start text-label font-normal">
            {b.head.length > 0 && (
              <thead>
                <tr className="bg-surface-raised">
                  {b.head.map((c, i) => (
                    <th key={i} className="px-3 py-2 text-start font-semibold first:rounded-s-md last:rounded-e-md">
                      <Text parts={c} />
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody className="divide-y divide-border">
              {b.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j} className={`px-3 py-2.5 align-top ${j === 0 ? "font-medium" : "text-muted-foreground"}`}>
                      <Text parts={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

function Text({ parts, hero }: { parts: Inline[]; hero?: boolean }) {
  const link = `font-semibold underline underline-offset-4 ${hero ? "text-white decoration-white/50" : "text-primary decoration-primary/40"}`;
  return parts.map((p, i) =>
    p.kind === "bold" ? (
      <strong key={i} className={`font-semibold ${hero ? "text-white" : "text-foreground"}`}>
        {p.text}
      </strong>
    ) : p.kind === "link" && p.to ? (
      <Link key={i} href={p.to} replace className={link}>
        {p.text}
      </Link>
    ) : p.kind === "link" && p.href ? (
      <a
        key={i}
        href={p.href}
        className={link}
        onClick={(e) => {
          e.preventDefault();
          haptic.tap();
          openExternal(p.href!);
        }}
      >
        {p.text}
      </a>
    ) : (
      <span key={i}>{p.text}</span>
    ),
  );
}
