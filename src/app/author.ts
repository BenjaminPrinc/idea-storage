import { useLiveQuery } from "dexie-react-hooks";
import { Author, type Author as AuthorType } from "../model/schema";
import { db } from "./db";

const KEY = "author";

/** Local author, `null` if not set yet, `undefined` while loading. */
export function useAuthor(): AuthorType | null | undefined {
  return useLiveQuery(
    async () => {
      const row = await db.settings.get(KEY);
      const parsed = Author.safeParse(row?.value);
      return parsed.success ? parsed.data : null;
    },
    [],
    undefined,
  );
}

/** Creates the author on first start or renames it, keeping the id stable. */
export async function saveAuthorName(name: string, existing: AuthorType | null): Promise<boolean> {
  const parsed = Author.safeParse({ id: existing?.id ?? crypto.randomUUID(), name });
  if (!parsed.success) return false;
  await db.settings.put({ key: KEY, value: parsed.data });
  return true;
}
