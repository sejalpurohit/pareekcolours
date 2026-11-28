import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import ProductOptionsScreen from '@frontend/screens/admin/ProductOptionsScreen';
import ProductsScreen from '@frontend/screens/admin/ProductsScreen';
import { addCatalogItem, deleteCatalogItem, getCatalog } from '@frontend/api-client/catalog';
import type { CatalogLists } from '@shared/api-types';

vi.mock('@frontend/api-client/catalog', () => ({ addCatalogItem: vi.fn(), updateCatalogItem: vi.fn(), deleteCatalogItem: vi.fn(), getCatalog: vi.fn() }));
const clients: QueryClient[] = [];
const initial: CatalogLists = {
  products: [], shades: [],
  qualities: [{ id: 'premium', type: 'quality', name: 'Premium', deletedAt: null }],
  packSizes: [{ id: 'four', type: 'pack_size', name: '4 L', deletedAt: null }],
};

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); vi.resetAllMocks(); });

const sections = [
  { type: 'quality' as const, key: 'qualities' as const, region: /^Qualities/i, field: 'Quality name', open: 'Add quality', add: 'Add', name: 'Professional', dropdown: 'Select qualities', original: 'Premium' },
  { type: 'shade' as const, key: 'shades' as const, region: /^Shades/i, field: 'Shade name', open: 'Add shade', add: 'Add', name: 'Ivory White', dropdown: 'Select shades', original: null },
  { type: 'pack_size' as const, key: 'packSizes' as const, region: /^Pack sizes/i, field: 'Pack size', open: 'Add pack size', add: 'Add size', name: '20 L', dropdown: 'Select pack sizes', original: '4 L' },
];

function show(withProducts = false) {
  let current = structuredClone(initial);
  vi.mocked(getCatalog).mockImplementation(async () => current);
  vi.mocked(addCatalogItem).mockImplementation(async input => {
    const item = { id: 'new-master', type: input.type, name: input.name, deletedAt: null };
    const key = sections.find(section => section.type === input.type)!.key;
    current = { ...current, [key]: [...current[key], item] };
    return item;
  });
  vi.mocked(deleteCatalogItem).mockImplementation(async id => {
    current = { ...current, qualities: current.qualities.filter(item => item.id !== id), shades: current.shades.filter(item => item.id !== id), packSizes: current.packSizes.filter(item => item.id !== id) };
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}><ProductOptionsScreen />{withProducts && <ProductsScreen />}</QueryClientProvider>);
}

async function openProductForm() {
  const button = screen.getByRole('button', { name: 'Add product' });
  await waitFor(() => expect(button).toBeEnabled());
  await userEvent.click(button);
  return screen.getByRole('dialog', { name: 'Add product' });
}

test('quality, shades and pack sizes show their lists with add forms initially hidden', async () => {
  show();
  expect(await screen.findByRole('heading', { level: 1, name: /^Product options$/i })).toBeInTheDocument();
  for (const { region, field, open } of sections) {
    const section = within(screen.getByRole('region', { name: region }));
    expect(section.getByRole('button', { name: open })).toBeInTheDocument();
    expect(section.queryByLabelText(field)).not.toBeInTheDocument();
  }
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test.each(sections)('adding and confirmed removal of $type refresh its product dropdown', async ({ type, region, field, open, add, name, dropdown, original }) => {
  show(true);
  const section = within(await screen.findByRole('region', { name: region }));
  await waitFor(() => expect(section.getByRole('button', { name: open })).toBeEnabled());
  await userEvent.click(section.getByRole('button', { name: open }));
  const dialog = screen.getByRole('dialog', { name: open });
  await userEvent.type(within(dialog).getByLabelText(field), name);
  await userEvent.click(within(dialog).getByRole('button', { name: add }));
  expect(addCatalogItem).toHaveBeenCalledExactlyOnceWith({ type, name });
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  await screen.findByRole('button', { name: `Delete ${name}` });
  let productDialog = await openProductForm();
  await userEvent.click(within(productDialog).getByRole('button', { name: dropdown }));
  expect(screen.getByRole('checkbox', { name })).toBeInTheDocument();
  await userEvent.click(within(productDialog).getByRole('button', { name: dropdown }));
  await userEvent.click(within(productDialog).getByRole('button', { name: 'Cancel' }));
  await userEvent.click(screen.getByRole('button', { name: `Delete ${name}` }));
  expect(deleteCatalogItem).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog', { name: `Delete ${name}?` })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: `Delete ${name}` })).not.toBeInTheDocument());
  expect(deleteCatalogItem).toHaveBeenCalledExactlyOnceWith('new-master');
  productDialog = await openProductForm();
  await userEvent.click(within(productDialog).getByRole('button', { name: dropdown }));
  expect(screen.queryByRole('checkbox', { name })).not.toBeInTheDocument();
  if (original) expect(screen.getByRole('checkbox', { name: original })).toBeInTheDocument();
});

test('master add dialogs discard cancelled drafts and open only the selected field', async () => {
  show();
  const addQuality = screen.getByRole('button', { name: 'Add quality' });
  await waitFor(() => expect(addQuality).toBeEnabled());
  await userEvent.click(addQuality);
  await userEvent.type(screen.getByLabelText('Quality name'), 'Discarded quality');
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(addCatalogItem).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Add shade' }));
  expect(screen.getByLabelText('Shade name')).toHaveValue('');
  expect(screen.queryByLabelText('Quality name')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
  await userEvent.click(addQuality);
  expect(screen.getByLabelText('Quality name')).toHaveValue('');
});

test('master add errors keep the dialog and draft available', async () => {
  show();
  vi.mocked(addCatalogItem).mockRejectedValue(new Error('That name already exists.'));
  const button = screen.getByRole('button', { name: 'Add shade' });
  await waitFor(() => expect(button).toBeEnabled());
  await userEvent.click(button);
  const dialog = screen.getByRole('dialog', { name: 'Add shade' });
  await userEvent.type(within(dialog).getByLabelText('Shade name'), 'Ivory');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('That name already exists.');
  expect(within(dialog).getByLabelText('Shade name')).toHaveValue('Ivory');
});

test('master add prevents closing during save and closes with feedback after refreshing', async () => {
  show();
  let resolve!: () => void;
  vi.mocked(addCatalogItem).mockImplementation(() => new Promise(done => { resolve = () => done({ id: 'new', name: 'Ivory', deletedAt: null }); }));
  const button = screen.getByRole('button', { name: 'Add shade' });
  await waitFor(() => expect(button).toBeEnabled());
  await userEvent.click(button);
  const dialog = screen.getByRole('dialog', { name: 'Add shade' });
  await userEvent.type(within(dialog).getByLabelText('Shade name'), 'Ivory');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
  expect(within(dialog).getByRole('button', { name: 'Close dialog' })).toBeDisabled();
  expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled();
  fireEvent(dialog, new Event('cancel', { cancelable: true }));
  expect(dialog).toBeInTheDocument();
  await act(async () => resolve());
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.getByRole('status')).toHaveTextContent('Shade added.');
});
