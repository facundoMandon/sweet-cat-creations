import * as React from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  Package,
  Users,
  ClipboardList,
  Bell,
  CalendarDays,
  Tags,
  Sparkles,
  LogOut,
  Menu,
  Store,
  X,
} from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { Button, buttonVariants } from "@/components/ui/button";
import { brand, content } from "@/config";
import { orderService } from "@/lib/services/orders";
import { tonoEstadoPedido } from "@/lib/estados";

type Enlace = {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
  contador?: "pendientes";
};

const grupos: { titulo: string; links: Enlace[] }[] = [
  {
    titulo: "Día a día",
    links: [
      { to: "/admin", label: "Inicio", icon: LayoutDashboard, exact: true },
      { to: "/admin/pedidos", label: "Pedidos", icon: ClipboardList, contador: "pendientes" },
      { to: "/admin/calendario", label: "Calendario", icon: CalendarDays },
    ],
  },
  {
    titulo: "Catálogo",
    links: [
      { to: "/admin/productos", label: "Productos", icon: Package },
      { to: "/admin/catalogo", label: "Categorías", icon: Tags },
      { to: "/admin/eventos", label: "Eventos", icon: Sparkles },
    ],
  },
  {
    titulo: "Clientes",
    links: [
      { to: "/admin/clientes", label: "Clientes", icon: Users },
      { to: "/admin/notificaciones", label: "Avisos enviados", icon: Bell },
    ],
  },
];

/** Sidebar del panel de administración, agrupada y con el contador de pendientes. */
export function AdminSidebar() {
  const [open, setOpen] = React.useState(false);
  const { usuario, logout } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { data: resumen } = useQuery({
    queryKey: ["pedidos", "resumen"],
    queryFn: orderService.resumen,
  });
  const pendientes =
    resumen?.pedidosPorEstado.find((e) => tonoEstadoPedido(e.estado) === "warning")?.cantidad ?? 0;

  const nav = (
    <nav className="flex flex-col gap-5">
      {grupos.map((g) => (
        <div key={g.titulo} className="flex flex-col gap-1">
          <p className="px-3 pb-1 text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
            {g.titulo}
          </p>
          {g.links.map(({ to, label, icon: Icon, exact, contador }) => {
            const active = exact ? pathname === to || pathname === `${to}/` : pathname.startsWith(to);
            const n = contador === "pendientes" ? pendientes : 0;
            return (
              <Link
                key={to}
                to={to}
                onClick={() => setOpen(false)}
                className={`flex h-10 items-center gap-3 rounded-[14px] px-3 text-[15px] font-bold transition-colors ${
                  active ? "bg-foreground text-background" : "text-foreground hover:bg-secondary"
                }`}
              >
                <Icon className="size-4" />
                <span className="flex-1">{label}</span>
                {n > 0 ? (
                  <span
                    className={`grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-extrabold ${
                      active ? "bg-primary text-primary-foreground" : "bg-primary/12 text-primary"
                    }`}
                    aria-label={`${n} pendientes`}
                  >
                    {n}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  const inicial = (usuario?.nombre ?? "A").trim().charAt(0).toUpperCase();
  const pie = (
    <div className="flex flex-col gap-2 border-t border-border pt-4">
      <div className="flex items-center gap-3 px-1">
        <span className="grid size-9 place-items-center rounded-full bg-secondary font-extrabold text-primary">
          {inicial}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-extrabold">{usuario?.nombre}</p>
          <p className="text-xs text-muted-foreground">Administrador</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            logout();
          }}
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
          className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <LogOut className="size-4" />
        </button>
      </div>
      <Link
        to="/"
        onClick={() => setOpen(false)}
        className={buttonVariants({ variant: "outline", size: "sm", className: "w-full" })}
      >
        <Store /> Ver tienda
      </Link>
    </div>
  );

  return (
    <>
      {/* Topbar mobile */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-card px-4 py-3 lg:hidden">
        <Link to="/admin" className="flex items-center gap-2">
          <img src={brand.assets.logo} alt="" className="size-8 object-contain" />
          <span className="font-display font-extrabold">{brand.name}</span>
          {pendientes > 0 ? (
            <span className="rounded-full bg-primary/12 px-2 text-xs font-extrabold text-primary">
              {pendientes} pendientes
            </span>
          ) : null}
        </Link>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={open ? "Cerrar menú" : "Abrir menú"}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X /> : <Menu />}
        </Button>
      </div>

      {open ? (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col gap-4 border-b border-border bg-card p-4 lg:hidden"
        >
          {nav}
          {pie}
        </motion.div>
      ) : null}

      {/* Sidebar desktop */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-7 overflow-y-auto border-r border-border bg-card p-5 lg:flex">
        <Link to="/admin" className="flex items-center gap-2.5 px-1">
          <img src={brand.assets.logo} alt="" className="size-10 object-contain" />
          <div>
            <p className="font-display text-lg font-extrabold leading-none">{brand.name}</p>
            <p className="text-xs text-muted-foreground">{content.nav.adminSubtitle}</p>
          </div>
        </Link>
        {nav}
        <div className="mt-auto">{pie}</div>
      </aside>
    </>
  );
}
