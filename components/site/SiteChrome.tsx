// The site's shared chrome: header with brand, nav, account area and phone menu,
// footer with the config's link groups. Every page renders both around <main>.
// Words come from lib/ui-strings.ts and lib/site-config.json (server-side);
// client behaviour (aria-current, the menu, the account state) lives in the
// kit's Header and the client modules it composes.
import Link from "next/link";
import { Brand, Header, Footer } from "@/components/Layout";
import { NavLinks } from "@/components/site/NavLinks";
import { AccountArea } from "@/components/AccountArea";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";

export function SiteHeader({ language }: { language?: string }) {
  const ui = uiStringsFor(language);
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
            name={siteConfig.brandName}
            logo={
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/brand/logo.svg" alt="" width={30} height={30} className="kb-brand-mark" />
            }
          />
        }
        links={<NavLinks items={siteConfig.nav} className="kb-navlink" />}
        actions={<AccountArea />}
        menuLabel={ui.chrome.menu}
      />
    </header>
  );
}

export function SiteFooter({ language }: { language?: string }) {
  const groups = siteConfig.footerGroups;
  return (
    <Footer
      className="kb-footer"
      smallprint={
        <>
          <p className="kb-footer-note">{siteConfig.footerNote}</p>
          <p className="kb-footer-fine">
            <a href="https://shipsite.ai" rel="noreferrer">Site built with ShipSite</a>
          </p>
        </>
      }
    >
      {(siteConfig.footerGroups ?? []).map((group) => (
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
