"use client";

// The site's shared chrome: header with brand, nav and phone menu, footer with
// the config's link groups. Every page renders both around <main>.
// Words come from the page's config (lib/site-config.json); aria-current is
// derived from the router here so no page has to pass it.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountArea } from "@/components/AccountArea";
import { Brand, Header, Footer } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import type { SiteConfig } from "@/lib/site-config";

function isActive(current: string, href: string): boolean {
  const trim = (path: string) => (path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path);
  const norm = (p: string) => (p === "/" || p === "" ? "" : trim(p));
  const here = norm(current || "/");
  const target = norm(href);
  if (target === "") return here === "";
  return here === target;
}

export function SiteHeader({
  config,
  currentPath,
  language,
}: {
  config: SiteConfig;
  currentPath?: string;
  language?: string;
}) {
  const ui = uiStringsFor(language);
  const pathname = usePathname() ?? "/";
  const path = currentPath ?? pathname;
  return (
    <header className="kb-header">
      <a href="#main" className="ss-skip">
        {ui.chrome.skip}
      </a>
      <Header
        className="kb-header-bar"
        brand={
          <Brand
            className="kb-brand"
            name={config.brandName}
            logo={
              config.brandLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={config.brandLogo === "/brand/logo.svg" ? "/brand/logo-light.svg" : config.brandLogo} alt="" width={30} height={30} className="brand-logo kb-brand-mark" />
              ) : null
            }
          />
        }
        links={
          <>
            {config.nav.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="kb-navlink"
                aria-current={isActive(path, link.href) ? "page" : undefined}
              >
                {link.label}
              </Link>
            ))}
          </>
        }
        menuLabel={ui.chrome.menu}
        actions={<AccountArea className="kb-account" />}
      />
    </header>
  );
}

export function SiteFooter({ config, language }: { config: SiteConfig; language?: string }) {
  const ui = uiStringsFor(language);
  void ui;
  return (
    <Footer className="kb-footer" smallprint={<p className="kb-footer-note">{config.footerNote}</p>}>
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
