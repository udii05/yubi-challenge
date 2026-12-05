"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import {
  Activity,
  BarChart3,
  FileText,
  Gauge,
  Megaphone,
  PhoneCall,
  Radio,
  ScrollText,
} from "lucide-react";
import { PramaanMark } from "@/components/mark";

const LINKS = [
  { href: "/", label: "Control room", icon: Activity },
  { href: "/live", label: "Live monitor", icon: Radio },
  { href: "/calls", label: "Calls", icon: PhoneCall },
  { href: "/campaigns", label: "Campaigns", icon: Megaphone },
  { href: "/rules", label: "Policies", icon: ScrollText },
  { href: "/scale", label: "Scale proof", icon: Gauge },
  { href: "/reports/camp-q3", label: "Reports", icon: FileText },
  { href: "/metrics", label: "Calibration", icon: BarChart3 },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href.startsWith("/reports") && pathname.startsWith("/reports")) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function NavLinks() {
  const pathname = usePathname();
  return (
    <>
      {LINKS.map((link) => {
        const active = isActive(pathname, link.href);
        const Icon = link.icon;
        return (
          <Link
            key={link.href}
            href={link.href}
            className={clsx("nav-item", active && "active")}
            aria-current={active ? "page" : undefined}
          >
            <Icon />
            <span>{link.label}</span>
          </Link>
        );
      })}
    </>
  );
}

export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="Pramaan 2.0 home">
      <PramaanMark />
      <span>
        <span className="brand-word">
          Pra<em>maan</em> <sup className="brand-version">2.0</sup>
        </span>
        <small>voice safety invariants</small>
      </span>
    </Link>
  );
}
