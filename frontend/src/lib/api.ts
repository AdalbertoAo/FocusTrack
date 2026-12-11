import { beginRequestActivity } from "@/lib/requestActivity";

interface ApiRequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: object;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function apiRequest<T>(
  path: string,
  accessToken: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "");
  if (!baseUrl) {
    throw new Error("Define NEXT_PUBLIC_API_BASE_URL para ligar ao backend.");
  }
  if (!accessToken) {
    throw new Error("A sessão expirou. Inicia sessão novamente.");
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
  };
  if (options.body) {
    headers["Content-Type"] = "application/json";
  }

  const finishRequestActivity = beginRequestActivity();
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });

    if (response.status === 204) {
      return undefined as T;
    }

    const responseText = await response.text();
    let payload: unknown;
    if (responseText) {
      try {
        payload = JSON.parse(responseText);
      } catch {
        throw new Error(`O backend devolveu uma resposta inválida (${response.status}).`);
      }
    }

    if (!response.ok) {
      const error = isRecord(payload) && isRecord(payload.error) ? payload.error : null;
      const message = error && typeof error.message === "string" ? error.message : null;
      throw new Error(message ?? `Pedido ao backend falhou (${response.status}).`);
    }

    return payload as T;
  } finally {
    finishRequestActivity();
  }
}
