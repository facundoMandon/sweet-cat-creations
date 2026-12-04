import * as React from "react";
import { useToast } from "@/components/ui/toast";
import { parseApiError } from "@/lib/errors";

export type FormErrors = Record<string, string | undefined>;

/** Regla de validación: devuelve el mensaje de error o null si está OK. */
export type Rule = () => string | null | undefined | false;

/**
 * Manejo uniforme de errores de formularios:
 * - `validate({ campo: regla })` valida en el cliente, marca los campos y hace
 *   foco en el primero inválido (busca el input por `name` dentro del form).
 * - `handleError(err)` traduce el error de la API: si trae `field`, lo muestra
 *   debajo de ese input; además muestra un toast "danger".
 * - `props(name)` conecta un campo: name, aria-invalid y limpia el error al editar.
 */
export function useFormErrors() {
  const { toast } = useToast();
  const formRef = React.useRef<HTMLFormElement>(null);
  const [errors, setErrors] = React.useState<FormErrors>({});

  const focus = React.useCallback((field: string) => {
    requestAnimationFrame(() => {
      const el = formRef.current?.querySelector<HTMLElement>(`[name="${field}"]`);
      el?.focus();
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }, []);

  const validate = React.useCallback(
    (rules: Record<string, Rule>): boolean => {
      const next: FormErrors = {};
      for (const [field, rule] of Object.entries(rules)) {
        const msg = rule();
        if (msg) next[field] = msg;
      }
      setErrors(next);
      const first = Object.keys(next)[0];
      if (first) {
        focus(first);
        toast("Revisá los campos marcados en rojo.", "warning");
        return false;
      }
      return true;
    },
    [focus, toast],
  );

  const handleError = React.useCallback(
    /** `alias` traduce el nombre de campo de la API al `name` del input. */
    (err: unknown, alias: Record<string, string> = {}) => {
      const e = parseApiError(err);
      if (e.field) {
        const campo = alias[e.field] ?? e.field;
        setErrors((prev) => ({ ...prev, [campo]: e.message }));
        focus(campo);
      }
      toast(e.message, "danger");
      return e;
    },
    [focus, toast],
  );

  const clear = React.useCallback((field: string) => {
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  }, []);

  const props = React.useCallback(
    (name: string) => ({
      name,
      "aria-invalid": errors[name] ? true : undefined,
      onInput: () => clear(name),
    }),
    [errors, clear],
  );

  return { formRef, errors, setErrors, validate, handleError, clear, props };
}

/** Reglas comunes. */
export const reglas = {
  requerido: (v: unknown, msg = "Este campo es obligatorio.") =>
    v === undefined || v === null || (typeof v === "string" && v.trim() === "") ? msg : null,
  positivo: (v: unknown, msg = "Ingresá un número mayor a 0.") => {
    const n = Number(v);
    return !Number.isFinite(n) || n <= 0 ? msg : null;
  },
  email: (v: string, msg = "Ingresá un email válido.") =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? null : msg,
};
