import "server-only";
import { dbError } from "@backend/http/errors";

type Page<T> = { data: T[] | null; error: { message: string; code?: string } | null };

/** Read sequential inclusive ranges; each callback keeps its feature's filters and stable ordering. */
export async function readAllPages<T>(fetchPage: (start: number, end: number) => PromiseLike<Page<T>>, pageSize = 1000): Promise<T[]> {
  const rows: T[] = [];
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await fetchPage(start, start + pageSize - 1);
    if (error) dbError(error);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < pageSize) return rows;
  }
}
