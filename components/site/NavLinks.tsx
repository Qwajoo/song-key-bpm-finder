"use client";

// The chrome's nav links. A client module only because aria-current needs the live
// pathname; every word arrives as a prop from SiteChrome (server), never from site-config.
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { label: string; href: string };

function normal(href: string): string {
  return href.endsWith("/") && href !== "/" ? href.slice(0, -1) : href;
}

export function NavLinks({ items, className }: { items: readonly NavItem[]; className?: string }) {
  const pathname = usePathname() ?? "/";
  const here = normal(pathname);
  return (
    <>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={className}
          aria-current={here === normal(item.href) ? "page" : undefined}
        >
          {item.label}
        </Link>
      ))}
    </>
  );
}
