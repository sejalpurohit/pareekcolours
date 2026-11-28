'use client';

import { useState } from 'react';
import type { CatalogItem, CatalogLists } from '@shared/api-types';
import { ManagementDialog } from './ManagementDialog';
import { ProductForm } from './ProductForm';

export function ProductConfigurationDialog({ product, catalog, onSaved, onClose }: {
  product: CatalogItem;
  catalog: CatalogLists;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return <ManagementDialog title={`Configure ${product.name}`} busy={busy} onClose={onClose}>
    <ProductForm product={product} catalog={catalog} onBusyChange={setBusy} onCancel={onClose} onSaved={async () => { await onSaved(); onClose(); }} />
  </ManagementDialog>;
}
