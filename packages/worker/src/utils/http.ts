import { HTTPError, readBody, type H3Event } from "nitro/h3";

export const fail = (status: number, message: string): never => {
  throw new HTTPError(message, { status });
};

export async function body<T extends object>(event: H3Event): Promise<Partial<T>> {
  const data = await readBody<T>(event).catch(() => undefined);
  if (!data || typeof data !== "object") fail(400, "Expected a JSON body.");
  return data as Partial<T>;
}

export const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
