import 'server-only';
import type { ApiAction } from '@backend/http/context';
import { createTransport, listTransports, deleteTransport, updateTransport, listTransportOptions } from '@backend/transports/transports.service';
import { transportListQuerySchema } from '@shared/schemas/transport';

export const listTransportsController: ApiAction = async ({ req, ctx }) => {
  const search = new URL(req.url).searchParams;
  const query = transportListQuerySchema.parse({ search: search.get("search") || undefined, status: search.get("status") || undefined });
  return { transports: await listTransports(ctx!, query) };
};

export const createTransportController: ApiAction = async ({ req, ctx }) => Response.json({ transport: await createTransport(ctx!, await req.json()) }, { status: 201 });

export const updateTransportController: ApiAction<{ id: string }> = async ({ req, ctx, params }) => ({ transport: await updateTransport(ctx!, params.id, await req.json()) });

export const deleteTransportController: ApiAction<{ id: string }> = async ({ ctx, params }) => { await deleteTransport(ctx!, params.id); };

export const listTransportOptionsController: ApiAction = async ({ ctx }) => ({ transports: await listTransportOptions(ctx!) });
