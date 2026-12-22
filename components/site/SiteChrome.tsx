// The site's shared chrome: header with brand, nav and phone menu, footer with the config's link groups.
// Every page renders both around <main>. The chrome is a client island (usePathname drives aria-current);
// it receives the whole site config as a prop from each server page and never imports lib/site-config.
// Words come from config (nav labels, footer groups, brand, note) and lib/ui-strings.ts (skip, menu).
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand, Header, Footer } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import type { SiteConfig } from "@/lib/site-config";

/** The header's own copy of a path, so "/" and "/tap-tempo/" compare equal wherever the slash lands. */
function samePath(a: string, b: string): boolean {
  const norm = (p: string) => (p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p);
  return norm(a) === norm(b);
}

export function SiteHeader({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const pathname = usePathname();
  const current = currentPath ?? pathname ?? "";
  const ui = uiStringsFor(config.language);
  return (
    <Header
      className="kb-header-bar"
      brand={
        <Brand
          className="kb-brand"
          name={config.brandName}
          logo={
            config.brandLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={config.brandLogo} alt="" width={30} height={30} className="brand-logo" />
            ) : undefined
          }
        />
      }
      links={(config.nav ?? []).map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="kb-navlink"
          aria-current={samePath(current, item.href) ? "page" : undefined}
        >
          {item.label}
        </Link>
      ))}
      menuLabel={ui.chrome.menu}
    />
  );
}

export function SiteFooter({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const ui = uiStringsFor(config.language);
  return (
    <Footer
      className="kb-footer"
      smallprint={
        <>
          <p className="kb-footer-note">{config.footerNote}</p>
          <p className="kb-footer-fine">
            <a href="https://shipsite.ai" rel="noreferrer">{ui.chrome.builtWith}</a>
          </p>
        </>
      }
    >
      {(config.footerGroups ?? []).map((group) => (
        <nav key={group.title} className="kb-footer-group" aria-label={group.title}>
          <h3 className="kb-footer-title">{group.title}</h3>
          <ul className="kb-footer-links">
            {group.links.map((link) => (
              <li key={link.href}>
                <Link href={link.href}>{link.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      ))}
    </Footer>
  );
}
