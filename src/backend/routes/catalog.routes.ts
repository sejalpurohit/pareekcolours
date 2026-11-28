import 'server-only';
import { withApi } from '@backend/http/handler';
import { listCatalogController, addCatalogItemController, deleteCatalogItemController, updateCatalogItemController } from '@backend/controllers/catalog.controller';

export const listCatalogRoute = withApi({ auth: "user" }, listCatalogController);
export const addCatalogItemRoute = withApi({ auth: "admin" }, addCatalogItemController);
export const deleteCatalogItemRoute = withApi<{ id: string }>({ auth: "admin" }, deleteCatalogItemController);
export const updateCatalogItemRoute = withApi<{ id: string }>({ auth: "admin" }, updateCatalogItemController);
