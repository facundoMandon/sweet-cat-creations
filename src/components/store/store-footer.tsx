import { Link } from "@tanstack/react-router";
import { Instagram, Facebook, Music2, MessageCircle, Twitter } from "lucide-react";
import { brand, content } from "@/config";
import { useAuth } from "@/context/auth-context";

const SOCIAL_ICONS = {
  instagram: Instagram,
  facebook: Facebook,
  tiktok: Music2,
  whatsapp: MessageCircle,
  x: Twitter,
} as const;

export function StoreFooter() {
  const { isAuthenticated } = useAuth();
  // "Ingresar" no tiene sentido si ya hay sesión.
  const nav = content.footer.nav.filter((item) => !(isAuthenticated && item.to === "/login"));
  return (
    <footer className="mt-20 bg-foreground text-background">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <img src={brand.assets.logo} alt="" className="size-11 rounded-xl bg-card object-contain p-1" />
          <div>
            <p className="font-display text-lg font-extrabold">{brand.name}</p>
            <p className="text-sm text-background/70">
              {content.footer.tagline}
            </p>
          </div>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-bold text-background/85">
          {nav.map((item) => (
            <Link key={item.to} to={item.to} className="hover:text-background hover:underline">
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex gap-2">
          {brand.social.map((s) => {
            const Icon = SOCIAL_ICONS[s.id];
            return (
              <a
                key={s.id}
                href={s.href}
                aria-label={s.label}
                className="grid size-11 place-items-center rounded-full bg-background/10 text-background transition-colors hover:bg-primary"
              >
                <Icon className="size-4" />
              </a>
            );
          })}
        </div>
      </div>
      <div className="border-t border-background/15 py-4 text-center text-xs text-background/60">
        {content.footer.copyright.replace(
          "%s",
          `${new Date().getFullYear()} ${brand.name}`,
        )}
      </div>
    </footer>
  );
}
