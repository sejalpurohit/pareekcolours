import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ProductsScreen from '@frontend/screens/admin/ProductsScreen';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { CatalogList } from '@frontend/components/admin/CatalogList';
import { CatalogForm } from '@frontend/components/admin/CatalogForm';
import { ProductConfigurationDialog } from '@frontend/components/admin/ProductConfigurationDialog';
import { addCatalogItem, updateCatalogItem, getCatalog } from '@frontend/api-client/catalog';
import type { CatalogLists } from '@shared/api-types';

vi.mock('@frontend/api-client/catalog', () => ({ addCatalogItem: vi.fn(), updateCatalogItem: vi.fn(), getCatalog: vi.fn(), deleteCatalogItem: vi.fn() }));
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
const clients: QueryClient[] = [];
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); vi.resetAllMocks(); });

test('catalogue deletion can be cancelled and requires confirmation before removing an item', async () => {
  const remove = vi.fn().mockResolvedValue(undefined);
  render(<CatalogList items={[{ id: 'p1', name: 'Interior Emulsion', deletedAt: null }]} onDelete={remove} searchable={false} />);
  await userEvent.click(screen.getByRole('button', { name: 'Delete Interior Emulsion' }));
  expect(remove).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog', { name: 'Delete Interior Emulsion?' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(remove).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Delete Interior Emulsion' }));
  expect(remove).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect(remove).toHaveBeenCalledExactlyOnceWith('p1');
});

test('duplicate errors stay beside the add field', async () => {
  vi.mocked(addCatalogItem).mockRejectedValue(new Error('That name already exists.'));
  render(<CatalogForm type="shade" onAdded={() => {}} />);
  await userEvent.type(screen.getByLabelText('Shade name'), 'Ivory White');
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('That name already exists.');
  expect(screen.getByLabelText('Shade name')).toHaveValue('Ivory White');
});

test('search finds shade names and codes without colours', async () => {
  render(<CatalogList items={[{ id: 's1', name: '8123 Ivory White', deletedAt: null }, { id: 's2', name: 'Sky Blue', deletedAt: null }]} onDelete={vi.fn()} noun="shade" />);
  await userEvent.type(screen.getByRole('searchbox', { name: 'Search shades' }), '8123');
  expect(screen.getByText('8123 Ivory White')).toBeInTheDocument();
  expect(screen.queryByText('Sky Blue')).not.toBeInTheDocument();
});

const legacyProduct = { id: 'p1', name: 'Interior Emulsion', deletedAt: null };
const catalog: CatalogLists = {
  products: [legacyProduct],
  shades: ['Ivory White', 'Sky Blue'].map((name, index) => ({ id: `shade-${index}`, name, deletedAt: null })),
  packSizes: ['4 L', '20 L', '20ltr Drum & Paste'].map((name, index) => ({ id: `pack-${index}`, name, deletedAt: null })),
  qualities: ['Premium', 'Standard'].map((name, index) => ({ id: `quality-${index}`, name, deletedAt: null })),
};

async function selectMaster(trigger: string, names: string[]) {
  const triggerName = new RegExp(`^${trigger}$`, 'i');
  await userEvent.click(screen.getByRole('button', { name: triggerName }));
  for (const name of names) await userEvent.click(screen.getByRole('checkbox', { name }));
  await userEvent.click(screen.getByRole('button', { name: triggerName }));
}

function showProducts(data = catalog) {
  vi.mocked(getCatalog).mockResolvedValue(data);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}><ProductsScreen /></QueryClientProvider>);
}

async function openProductForm() {
  const add = screen.getByRole('button', { name: 'Add product' });
  await waitFor(() => expect(add).toBeEnabled());
  await userEvent.click(add);
  return screen.getByRole('dialog', { name: 'Add product' });
}
async function showProductForm() { showProducts(); return openProductForm(); }

test('the existing list exposes product configuration without changing delete behavior', async () => {
  const configure = vi.fn();
  const remove = vi.fn();
  render(<CatalogList items={[legacyProduct]} onDelete={remove} onConfigure={configure} noun="product" />);
  await userEvent.click(screen.getByRole('button', { name: 'Configure Interior Emulsion' }));
  expect(configure).toHaveBeenCalledExactlyOnceWith(legacyProduct);
  expect(remove).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Delete Interior Emulsion' })).toBeInTheDocument();
});

test('a legacy product shows its shared options as explicit master selections before saving', async () => {
  const saved = vi.fn().mockResolvedValue(undefined);
  const close = vi.fn();
  vi.mocked(updateCatalogItem).mockResolvedValue(legacyProduct);
  render(<ProductConfigurationDialog product={legacyProduct} catalog={catalog} onSaved={saved} onClose={close} />);
  expect(screen.getByText(/not configured for ordering/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Save product' }));
  expect(updateCatalogItem).toHaveBeenCalledExactlyOnceWith('p1', { name: 'Interior Emulsion', variants: [{ quality: null, shades: ['Ivory White', 'Sky Blue'], packSizes: ['4 L', '20 L', '20ltr Drum & Paste'] }] });
  expect(saved).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledOnce();
});

test('admins can save a product with master packing and no quality or shade', async () => {
  const saved = vi.fn().mockResolvedValue(undefined);
  const product = { ...legacyProduct, variants: [{ quality: null, shades: [], packSizes: ['20ltr Drum & Paste'] }] };
  vi.mocked(updateCatalogItem).mockResolvedValue(product);
  render(<ProductConfigurationDialog product={product} catalog={catalog} onSaved={saved} onClose={vi.fn()} />);
  expect(screen.queryByRole('textbox', { name: /Quality|Shade|Pack/ })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Save product' }));
  expect(updateCatalogItem).toHaveBeenCalledExactlyOnceWith('p1', { name: 'Interior Emulsion', variants: product.variants });
  expect(saved).toHaveBeenCalledOnce();
});

test('adding a product assigns qualities, shades and pack sizes directly to that product', async () => {
  vi.mocked(addCatalogItem).mockResolvedValue({ ...legacyProduct, id: 'new' });
  await showProductForm();
  await userEvent.type(await screen.findByLabelText('Product name'), 'New Finish');
  await selectMaster('Select qualities', ['Premium', 'Standard']);
  await selectMaster('Select shades', ['Ivory White', 'Sky Blue']);
  await selectMaster('Select pack sizes', ['4 L', '20 L']);
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Add product' })).getByRole('button', { name: 'Add product' }));
  await waitFor(() => expect(addCatalogItem).toHaveBeenCalledOnce());
  expect(addCatalogItem).toHaveBeenCalledWith({ type: 'product', name: 'New Finish', variants: [
    { quality: 'Premium', shades: ['Ivory White', 'Sky Blue'], packSizes: ['4 L', '20 L'] },
    { quality: 'Standard', shades: ['Ivory White', 'Sky Blue'], packSizes: ['4 L', '20 L'] },
  ] });
});

test('the three product option selectors stay peers after selecting multiple qualities', async () => {
  await showProductForm();
  await screen.findByLabelText('Product name');
  await selectMaster('Select qualities', ['Premium', 'Standard']);
  const group = screen.getByRole('group', { name: /^Product options$/i });
  const options = within(group);
  const qualities = options.getByRole('button', { name: 'Select qualities' });
  const shades = options.getByRole('button', { name: 'Select shades' });
  const packs = options.getByRole('button', { name: 'Select pack sizes' });
  expect(qualities.parentElement?.parentElement).toHaveClass('product-option-fields');
  expect(shades.parentElement?.parentElement).toBe(qualities.parentElement?.parentElement);
  expect(packs.parentElement?.parentElement).toBe(qualities.parentElement?.parentElement);
  expect(group.querySelectorAll('.master-select')).toHaveLength(3);
  expect(group.querySelectorAll('fieldset')).toHaveLength(0);
  expect(screen.queryByRole('button', { name: /Select (shades|pack sizes) for/ })).not.toBeInTheDocument();
});

test('adding and removing qualities preserves the product shades and pack sizes', async () => {
  vi.mocked(addCatalogItem).mockResolvedValue({ ...legacyProduct, id: 'new' });
  await showProductForm();
  await userEvent.type(await screen.findByLabelText('Product name'), 'New Finish');
  await selectMaster('Select shades', ['Sky Blue']);
  await selectMaster('Select pack sizes', ['4 L']);
  await selectMaster('Select qualities', ['Premium', 'Standard']);
  expect(screen.getByRole('button', { name: 'Select shades' })).toHaveTextContent('Sky Blue');
  expect(screen.getByRole('button', { name: 'Select pack sizes' })).toHaveTextContent('4 L');
  await selectMaster('Select qualities', ['Premium', 'Standard']);
  expect(screen.getByRole('button', { name: 'Select shades' })).toHaveTextContent('Sky Blue');
  expect(screen.getByRole('button', { name: 'Select pack sizes' })).toHaveTextContent('4 L');
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Add product' })).getByRole('button', { name: 'Add product' }));
  await waitFor(() => expect(addCatalogItem).toHaveBeenCalledExactlyOnceWith({ type: 'product', name: 'New Finish', variants: [{ quality: null, shades: ['Sky Blue'], packSizes: ['4 L'] }] }));
});

test('editing combines existing selections into product-level lists and keeps the product identity', async () => {
  const product = { ...legacyProduct, variants: [
    { quality: 'Premium', shades: ['Ivory White'], packSizes: ['4 L'] },
    { quality: 'Standard', shades: [], packSizes: ['20 L'] },
  ] };
  vi.mocked(updateCatalogItem).mockResolvedValue(product);
  render(<ProductConfigurationDialog product={product} catalog={catalog} onSaved={vi.fn().mockResolvedValue(undefined)} onClose={vi.fn()} />);
  expect(screen.getByRole('button', { name: 'Select pack sizes' })).toHaveTextContent('4 L, 20 L');
  await selectMaster('Select shades', ['Sky Blue']);
  await selectMaster('Select pack sizes', ['20ltr Drum & Paste']);
  await userEvent.click(screen.getByRole('button', { name: 'Save product' }));
  expect(updateCatalogItem).toHaveBeenCalledExactlyOnceWith('p1', { name: 'Interior Emulsion', variants: [
    { quality: 'Premium', shades: ['Ivory White', 'Sky Blue'], packSizes: ['4 L', '20 L', '20ltr Drum & Paste'] },
    { quality: 'Standard', shades: ['Ivory White', 'Sky Blue'], packSizes: ['4 L', '20 L', '20ltr Drum & Paste'] },
  ] });
});

test('master dropdowns are searchable and do not accept arbitrary choices', async () => {
  await showProductForm();
  await screen.findByLabelText('Product name');
  await userEvent.click(screen.getByRole('button', { name: 'Select qualities' }));
  const search = screen.getByRole('searchbox', { name: 'Search qualities' });
  await userEvent.type(search, 'Prem');
  expect(screen.getByRole('checkbox', { name: 'Premium' })).toBeInTheDocument();
  expect(screen.queryByRole('checkbox', { name: 'Standard' })).not.toBeInTheDocument();
  await userEvent.clear(search);
  await userEvent.type(search, 'Unknown quality');
  expect(screen.queryByRole('checkbox', { name: 'Unknown quality' })).not.toBeInTheDocument();
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('searchbox', { name: 'Search qualities' })).not.toBeInTheDocument();
  expect(addCatalogItem).not.toHaveBeenCalled();
});

test('the product requires at least one pack size regardless of selected qualities', async () => {
  await showProductForm();
  await userEvent.type(await screen.findByLabelText('Product name'), 'New Finish');
  await selectMaster('Select qualities', ['Premium', 'Standard']);
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Add product' })).getByRole('button', { name: 'Add product' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Choose at least one pack size.');
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  expect(addCatalogItem).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Product name')).toHaveValue('New Finish');
});

test('a removed master selection is shown and must be cleared before saving', async () => {
  const product = { ...legacyProduct, variants: [{ quality: null, shades: ['Removed shade'], packSizes: ['4 L'] }] };
  vi.mocked(updateCatalogItem).mockResolvedValue(product);
  render(<ProductConfigurationDialog product={product} catalog={catalog} onSaved={vi.fn().mockResolvedValue(undefined)} onClose={vi.fn()} />);
  expect(screen.getByText('Removed shade (unavailable)')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Save product' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/unavailable|master/i);
  expect(updateCatalogItem).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: /Remove.*Removed shade/i }));
  await userEvent.click(screen.getByRole('button', { name: 'Save product' }));
  expect(updateCatalogItem).toHaveBeenCalledExactlyOnceWith('p1', { name: 'Interior Emulsion', variants: [{ quality: null, shades: [], packSizes: ['4 L'] }] });
});

test('a failed configuration update retains input and cancellation never saves', async () => {
  vi.mocked(updateCatalogItem).mockRejectedValue(new Error('That name already exists.'));
  const close = vi.fn();
  const saved = vi.fn();
  render(<ProductConfigurationDialog product={legacyProduct} catalog={catalog} onSaved={saved} onClose={close} />);
  await userEvent.clear(screen.getByLabelText('Product name'));
  await userEvent.type(screen.getByLabelText('Product name'), 'Another product');
  await userEvent.click(screen.getByRole('button', { name: 'Save product' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('That name already exists.');
  expect(screen.getByLabelText('Product name')).toHaveValue('Another product');
  expect(saved).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(close).toHaveBeenCalledOnce();
  expect(updateCatalogItem).toHaveBeenCalledOnce();
});

test('products initially show the list, and cancelling an add discards its draft', async () => {
  showProducts();
  await screen.findByRole('button', { name: 'Configure Interior Emulsion' });
  expect(screen.queryByLabelText('Product name')).not.toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await openProductForm();
  await userEvent.type(screen.getByLabelText('Product name'), 'Discarded draft');
  await selectMaster('Select pack sizes', ['4 L']);
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(addCatalogItem).not.toHaveBeenCalled();
  await openProductForm();
  expect(screen.getByLabelText('Product name')).toHaveValue('');
  expect(screen.getByRole('button', { name: 'Select pack sizes' })).not.toHaveTextContent('4 L');
});

test('failed product creation keeps the add dialog and entered options available', async () => {
  vi.mocked(addCatalogItem).mockRejectedValue(new Error('That name already exists.'));
  const dialog = await showProductForm();
  await userEvent.type(screen.getByLabelText('Product name'), 'New Finish');
  await selectMaster('Select pack sizes', ['4 L']);
  await userEvent.click(within(dialog).getByRole('button', { name: 'Add product' }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('That name already exists.');
  expect(dialog).toBeInTheDocument();
  expect(screen.getByLabelText('Product name')).toHaveValue('New Finish');
  expect(screen.getByRole('button', { name: 'Select pack sizes' })).toHaveTextContent('4 L');
});

test('product add blocks cancellation while saving and closes with feedback on success', async () => {
  let resolve!: () => void;
  vi.mocked(addCatalogItem).mockImplementation(() => new Promise(done => { resolve = () => done({ ...legacyProduct, id: 'new' }); }));
  const dialog = await showProductForm();
  await userEvent.type(screen.getByLabelText('Product name'), 'New Finish');
  await selectMaster('Select pack sizes', ['4 L']);
  await userEvent.click(within(dialog).getByRole('button', { name: 'Add product' }));
  expect(within(dialog).getByRole('button', { name: 'Close dialog' })).toBeDisabled();
  expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled();
  fireEvent(dialog, new Event('cancel', { cancelable: true }));
  expect(dialog).toBeInTheDocument();
  await act(async () => resolve());
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.getByRole('status')).toHaveTextContent('Product added.');
});
