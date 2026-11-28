import 'server-only';
import type { ApiAction } from '@backend/http/context';
import { listCatalog, addCatalogItem, deleteCatalogItem, updateCatalogItem } from '@backend/catalog/catalog.service';

export const listCatalogController: ApiAction = async ({ req, ctx }) => listCatalog(ctx!, { includeDeleted: new URL(req.url).searchParams.get("all") === "true" });

export const addCatalogItemController: ApiAction = async ({ req, ctx }) => Response.json({ item: await addCatalogItem(ctx!, await req.json()) }, { status: 201 });

export const deleteCatalogItemController: ApiAction<{ id: string }> = async ({ ctx, params }) => { await deleteCatalogItem(ctx!, params.id); };

export const updateCatalogItemController: ApiAction<{ id: string }> = async ({ req, ctx, params }) => ({ item: await updateCatalogItem(ctx!, params.id, await req.json()) });
