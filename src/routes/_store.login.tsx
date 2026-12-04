import * as React from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { LogIn, UserPlus } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { GoogleSignInButton } from "@/components/google-signin-button";
import { Button } from "@/components/ui/button";
import { Field, InlineAlert, Input } from "@/components/ui/field";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { useFormErrors, reglas } from "@/hooks/use-form-errors";
import { brand, content, seoMeta } from "@/config";

interface LoginSearch {
  next?: string | undefined;
}

export const Route = createFileRoute("/_store/login")({
  validateSearch: (search: Record<string, unknown>): LoginSearch => ({
    next: typeof search["next"] === "string" ? search["next"] : undefined,
  }),
  head: () => ({ meta: seoMeta("login") }),
  component: LoginPage,
});

function LoginPage() {
  const { next } = Route.useSearch();
  const { login, register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [modo, setModo] = React.useState<"login" | "registro">("login");
  const [nombre, setNombre] = React.useState("");
  const [apellido, setApellido] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [telefono, setTelefono] = React.useState("");
  const [direccion, setDireccion] = React.useState("");
  const [error, setError] = React.useState("");
  const [cargando, setCargando] = React.useState(false);

  const { formRef, errors, setErrors, validate, handleError, props } = useFormErrors();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const registro = modo === "registro";
    const ok = validate({
      nombre: () => (registro ? reglas.requerido(nombre, "Ingresá tu nombre.") : null),
      apellido: () =>
        !registro
          ? null
          : !apellido.trim()
            ? "Ingresá tu apellido."
            : apellido.trim().length > 50
              ? "Máximo 50 caracteres."
              : null,
      email: () => reglas.requerido(email, "Ingresá tu correo.") || reglas.email(email),
      password: () =>
        !password
          ? "Ingresá tu contraseña."
          : registro && password.length < 6
            ? "La contraseña debe tener al menos 6 caracteres."
            : null,
      telefono: () =>
        !registro
          ? null
          : !telefono.trim()
            ? "Ingresá tu teléfono."
            : !/^[\d\s+()-]{6,50}$/.test(telefono.trim())
              ? "Sólo números, espacios, + y - (mínimo 6)."
              : null,
      direccion: () =>
        !registro
          ? null
          : !direccion.trim()
            ? "Ingresá tu dirección."
            : direccion.trim().length > 250
              ? "Máximo 250 caracteres."
              : null,
    });
    if (!ok) return;
    setCargando(true);
    try {
      const usuario =
        modo === "login"
          ? await login(email, password)
          : await register({
              nombre: nombre.trim(),
              apellido: apellido.trim(),
              email: email.trim(),
              password,
              telefono: telefono.trim(),
              direccion: direccion.trim(),
            });
      toast(`¡Hola, ${usuario.nombre}!`, "success");
      if (usuario.rol === "admin") navigate({ to: "/admin" });
      else if (next === "/pedidos") navigate({ to: "/pedidos" });
      else navigate({ to: "/" });
    } catch (err) {
      const apiError = handleError(err);
      if (!apiError.field) setError(apiError.message);
    } finally {
      setCargando(false);
    }
  };

  const entrarConGoogle = async (credential: string) => {
    setError("");
    setCargando(true);
    try {
      const usuario = await loginWithGoogle(credential);
      toast(`¡Hola, ${usuario.nombre}!`, "success");
      if (usuario.rol === "admin") navigate({ to: "/admin" });
      else if (next === "/pedidos") navigate({ to: "/pedidos" });
      else navigate({ to: "/" });
    } catch (err) {
      setError(handleError(err).message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col px-4 py-14">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 200, damping: 20 }}
      >
        <div className="mb-6 text-center">
          <img
            src="/mascot-cat.png"
            alt=""
            className="mx-auto size-20 object-contain animate-float-slow"
          />
          <h1 className="mt-3 font-display text-3xl font-extrabold">
            {modo === "login" ? "Bienvenido de nuevo" : "Creá tu cuenta"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {modo === "login"
              ? "Ingresá para ver tus pedidos"
              : "Guardá tus datos y comprá más rápido"}
          </p>
        </div>

        <Card>
          <CardContent className="p-6">
            <div className="mb-5 grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
              {(["login", "registro"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    setModo(m);
                    setError("");
                    setErrors({});
                  }}
                  className={`rounded-full py-2 font-display text-sm font-bold transition-colors ${
                    modo === m
                      ? "bg-card text-primary shadow-kawaii"
                      : "text-muted-foreground"
                  }`}
                >
                  {m === "login" ? "Ingresar" : "Registrarme"}
                </button>
              ))}
            </div>

            <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-4">
              {modo === "registro" ? (
                <>
                  <Field label="Nombre" htmlFor="nombre" required error={errors["nombre"]}>
                    <Input
                      {...props("nombre")}
                      id="nombre"
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      placeholder="Sofía"
                    />
                  </Field>
                  <Field label="Apellido" htmlFor="apellido" required error={errors["apellido"]}>
                    <Input
                      {...props("apellido")}
                      id="apellido"
                      value={apellido}
                      maxLength={50}
                      onChange={(e) => setApellido(e.target.value)}
                      placeholder="Pérez"
                    />
                  </Field>
                </>
              ) : null}
              <Field label="Correo" htmlFor="email" required error={errors["email"]}>
                <Input
                  {...props("email")}
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@email.com"
                />
              </Field>
              <Field label="Contraseña" htmlFor="password" required error={errors["password"]}>
                <Input
                  {...props("password")}
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </Field>
              {modo === "registro" ? (
                <>
                  <Field label="Teléfono" htmlFor="telefono" required error={errors["telefono"]}>
                    <Input
                      {...props("telefono")}
                      id="telefono"
                      type="tel"
                      value={telefono}
                      maxLength={50}
                      onChange={(e) => setTelefono(e.target.value)}
                      placeholder="11 5555 5555"
                    />
                  </Field>
                  <Field
                    label="Dirección"
                    htmlFor="direccion"
                    required
                    error={errors["direccion"]}
                    hint="La usamos como dirección de envío por defecto; podés cambiarla en cada pedido."
                  >
                    <Input
                      {...props("direccion")}
                      id="direccion"
                      value={direccion}
                      maxLength={250}
                      onChange={(e) => setDireccion(e.target.value)}
                      placeholder="Av. Siempreviva 742"
                    />
                  </Field>
                </>
              ) : null}


              {error ? <InlineAlert variant="danger">{error}</InlineAlert> : null}

              <Button type="submit" size="lg" disabled={cargando}>
                {modo === "login" ? <LogIn /> : <UserPlus />}
                {cargando
                  ? "Un segundo..."
                  : modo === "login"
                    ? "Ingresar"
                    : "Crear cuenta"}
              </Button>
            </form>

            {modo === "login" ? (
              <p className="mt-3 text-center text-sm">
                <Link
                  to="/recuperar"
                  className="font-semibold text-muted-foreground hover:text-primary"
                >
                  ¿Olvidaste tu contraseña?
                </Link>
              </p>
            ) : null}

            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-border" />
              <span className="text-xs font-bold uppercase text-muted-foreground">
                o
              </span>
              <span className="h-px flex-1 bg-border" />
            </div>

            <GoogleSignInButton
              onCredential={entrarConGoogle}
              onError={setError}
              disabled={cargando}
            />

            {brand.features.demoCredentials && content.demo ? (
              <div className="mt-5 rounded-2xl bg-secondary/40 p-4 text-xs">
                <p className="mb-1 font-display font-bold">Cuentas demo</p>
                <p>{content.demo.admin}</p>
                <p>{content.demo.cliente}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          <Link to="/catalogo" search={{}} className="font-bold hover:text-primary">
            Seguir explorando el catálogo
          </Link>
        </p>
      </motion.div>
    </div>
  );
}
