import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import NewOrderScreen from '@frontend/screens/dealer/NewOrderScreen';
import ProductsScreen from '@frontend/screens/admin/ProductsScreen';
import { api, ApiError } from '@frontend/api-client/client';
import { createOrder } from '@frontend/api-client/orders';
import { getCatalog, addCatalogItem, deleteCatalogItem } from '@frontend/api-client/catalog';
import type { CatalogLists, TransportChoice } from '@shared/api-types';

vi.mock('@frontend/api-client/client', async importOriginal => ({
  ...await importOriginal<typeof import('@frontend/api-client/client')>(),
  api: vi.fn(),
}));
vi.mock('@frontend/api-client/orders', () => ({ createOrder: vi.fn() }));
vi.mock('@frontend/api-client/catalog', () => ({ getCatalog: vi.fn(), addCatalogItem: vi.fn(), updateCatalogItem: vi.fn(), deleteCatalogItem: vi.fn() }));
// The screen state and its existing order flow are under test. The shared
// searchable combobox has its own accessible widget implementation.
vi.mock('@frontend/components/ui', async importOriginal => ({
  ...await importOriginal<typeof import('@frontend/components/ui')>(),
  SearchSelect: ({ label, value, onChange, options }: { label: string; value: string; onChange: (name: string) => void; options: { name: string }[] }) =>
    <label>{label}<select aria-label={label} value={value} onChange={event => onChange(event.target.value)}><option value="">Choose an option</option>{options.map(option => <option key={option.name} value={option.name}>{option.name}</option>)}</select></label>,
}));

const fixture: CatalogLists = {
  qualities: ['Premium', 'PRIMER', 'COLOUR'].map((name, index) => ({ id: `quality-${index}`, name, deletedAt: null })),
  products: [
    { id: 'interior', name: 'Interior Emulsion', deletedAt: null, variants: [{ quality: null, shades: ['Ivory White'], packSizes: ['4 L'] }] },
    { id: 'unconfigured', name: 'Awaiting Configuration', deletedAt: null, variants: null },
    { id: 'aluminum', name: 'Aluminum Paint', deletedAt: null, variants: [
      { quality: 'Premium', shades: [], packSizes: ['200ml x20pc box'] },
    ] },
    { id: 'bcp', name: 'BASE COAT PRIMER [BCP]', deletedAt: null, variants: [
      { quality: 'PRIMER', shades: ['PRIMER', 'Aquamarine'], packSizes: ['1ltr x6pc Box', '20ltr Bucket'] },
      { quality: 'COLOUR', shades: ['PRIMER', 'Aquamarine'], packSizes: ['1ltr x6pc Box', '20ltr Bucket'] },
    ] },
    { id: 'latex', name: 'PARCON IWC+', deletedAt: null, variants: [
      { quality: null, shades: [], packSizes: ['10Kgs'] },
    ] },
  ],
  shades: ['Ivory White', 'PRIMER', 'Aquamarine'].map((name, index) => ({ id: `shade-${index}`, name, deletedAt: null })),
  packSizes: ['4 L', '200ml x20pc box', '1ltr x6pc Box', '20ltr Bucket', '10Kgs'].map((name, index) => ({ id: `pack-${index}`, name, deletedAt: null })),
};

const transportChoices: TransportChoice[] = [
  { id: '11111111-1111-4111-8111-111111111111', name: 'Kolkata Roadways' },
  { id: '22222222-2222-4222-8222-222222222222', name: 'Eastern Carriers' },
];
const clients: QueryClient[] = [];
function show(catalog = fixture, loadTransports: () => Promise<{ transports: TransportChoice[] }> = async () => ({ transports: transportChoices })) {
  vi.mocked(api).mockImplementation(async path => path === '/api/transports/options' ? loadTransports() : catalog);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}><NewOrderScreen /></QueryClientProvider>);
}
async function chooseProduct(name: string) {
  await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Product 1' }), name);
}
async function chooseQuality(name: string) {
  await userEvent.selectOptions(screen.getByRole('combobox', { name: /Quality/ }), name);
}
async function addPack(packSize: string, quantity = 1) {
  await userEvent.click(screen.getByRole('radio', { name: packSize }));
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Number of packs' }), { target: { value: String(quantity) } });
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
}
function addedItem(index: number) { return screen.getByRole('listitem', { name: `Item ${index}` }); }
async function reviewOrder(selectTransport = true) {
  const transport = screen.queryByRole('combobox', { name: 'Transport company' });
  if (selectTransport && transport && !(transport as HTMLSelectElement).value) {
    await waitFor(() => expect(transport).toBeEnabled());
    await userEvent.selectOptions(transport, transportChoices[0].id);
  }
  await userEvent.click(screen.getByRole('button', { name: 'Review' }));
}

function expectNoAddressEntry() {
  for (const label of ['Address line 1', 'Address line 2 (optional)', 'PIN code', 'City / town', 'State / Union Territory']) {
    expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
  }
  expect(screen.queryByText('Final destination')).not.toBeInTheDocument();
}

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
beforeEach(() => {
  vi.mocked(createOrder).mockResolvedValue({ orderId: 'ORD-ABC234', status: 'created', createdAt: '2026-11-28T12:00:00Z' });
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); vi.clearAllMocks(); vi.restoreAllMocks(); focusManager.setFocused(undefined); });

test('the configured product, shade, quantity input and two-step review flow still works', async () => {
  const { container } = show();
  await chooseProduct('Interior Emulsion');
  expect(container.querySelector('.product-card')).toBeInTheDocument();
  expect(screen.getByText('Step 1 of 2: add products')).toBeInTheDocument();
  expect(screen.queryByRole('combobox', { name: /Quality/ })).not.toBeInTheDocument();
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Shade' }), 'Ivory White');
  await userEvent.click(screen.getByRole('radio', { name: '4 L' }));
  await userEvent.clear(screen.getByRole('spinbutton', { name: 'Number of packs' }));
  await userEvent.type(screen.getByRole('spinbutton', { name: 'Number of packs' }), '10');
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  await reviewOrder();
  expect(screen.getByText('Step 2 of 2: review')).toBeInTheDocument();
  expect(screen.getByRole('cell', { name: '10' })).toBeInTheDocument();
  expect(screen.getByRole('cell', { name: '4 L' })).toBeInTheDocument();
  expect(screen.queryByRole('columnheader', { name: 'Quality' })).not.toBeInTheDocument();
  expectNoAddressEntry();
  await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
  await userEvent.click(screen.getByRole('radio', { name: 'Direct delivery' }));
  expect(screen.getByRole('radio', { name: 'Transport' })).toHaveAttribute('aria-checked', 'false');
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  expect(screen.getByRole('radio', { name: 'Direct delivery' })).toHaveAttribute('aria-checked', 'false');
  await reviewOrder();
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await waitFor(() => expect(createOrder).toHaveBeenCalledOnce());
  expect(vi.mocked(createOrder).mock.calls[0][0]).toMatchObject({
    deliveryType: 'transport',
    transportId: transportChoices[0].id,
    deliveryAddress: null,
    items: [{ product: 'Interior Emulsion', shade: 'Ivory White', packSize: '4 L', quantity: 10 }],
  });
  await userEvent.click(await screen.findByRole('button', { name: 'New order' }));
  await userEvent.click(screen.getByRole('radio', { name: 'Direct delivery' }));
  expectNoAddressEntry();
});

test('a quality-only product hides shade and submits its quality without a fake shade', async () => {
  show();
  await chooseProduct('Aluminum Paint');
  await chooseQuality('Premium');
  expect(screen.queryByRole('combobox', { name: 'Shade' })).not.toBeInTheDocument();
  expect(screen.queryByRole('radio', { name: '4 L' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('radio', { name: '200ml x20pc box' }));
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  await userEvent.click(screen.getByRole('radio', { name: 'Direct delivery' }));
  await reviewOrder();
  expect(screen.getByRole('columnheader', { name: 'Quality' })).toBeInTheDocument();
  expect(screen.getByRole('cell', { name: 'Premium' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await waitFor(() => expect(createOrder).toHaveBeenCalledOnce());
  expect(vi.mocked(createOrder).mock.calls[0][0].items).toEqual([{ product: 'Aluminum Paint', quality: 'Premium', shade: null, packSize: '200ml x20pc box', quantity: 1 }]);
});

test('Add requires a configured product’s shade without requiring delivery details first', async () => {
  show();
  await chooseProduct('Interior Emulsion');
  await userEvent.click(screen.getByRole('radio', { name: '4 L' }));
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  expect(screen.getByText('Step 1 of 2: add products')).toBeInTheDocument();
  expect(screen.getByText(/Choose a shade available for this product/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Edit item 1' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Submit order' })).not.toBeInTheDocument();
  expect(createOrder).not.toHaveBeenCalled();
});

test('products with neither attribute can be ordered even when the global shade directory is empty', async () => {
  show({ ...fixture, products: fixture.products.filter(product => product.name === 'PARCON IWC+'), shades: [] });
  await chooseProduct('PARCON IWC+');
  expect(screen.queryByRole('combobox', { name: /Quality|Shade/ })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Review' })).toBeEnabled();
  expect(screen.queryByText(/catalogue is being prepared/)).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('radio', { name: '10Kgs' }));
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  await userEvent.click(screen.getByRole('radio', { name: 'Direct delivery' }));
  await reviewOrder();
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await waitFor(() => expect(createOrder).toHaveBeenCalledOnce());
  expect(vi.mocked(createOrder).mock.calls[0][0].items).toEqual([{ product: 'PARCON IWC+', quality: null, shade: null, packSize: '10Kgs', quantity: 1 }]);
});

test('unconfigured products remain hidden until the admin selects product options', async () => {
  show({ ...fixture, products: fixture.products.filter(product => product.id === 'unconfigured') });
  expect(await screen.findByText(/catalogue is being prepared/)).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'Awaiting Configuration' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Review' })).toBeDisabled();
  expect(createOrder).not.toHaveBeenCalled();
});

test('before selecting a product the dealer sees no master options or quantity input', async () => {
  show();
  expect(await screen.findByRole('combobox', { name: 'Product 1' })).toHaveValue('');
  expect(screen.getByText('Choose a product to see its options.')).toBeInTheDocument();
  expect(screen.queryByRole('combobox', { name: /Quality|Shade/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('spinbutton', { name: 'Number of packs' })).not.toBeInTheDocument();
  expect(screen.queryByRole('radio', { name: '4 L' })).not.toBeInTheDocument();
  expect(screen.queryByRole('radio', { name: '10Kgs' })).not.toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'Awaiting Configuration' })).not.toBeInTheDocument();
});

test('a selected product shows only its admin-assigned quality, shade and pack choices', async () => {
  const catalog = structuredClone(fixture);
  catalog.qualities.push({ id: 'unused-quality', name: 'Unused quality', deletedAt: null });
  catalog.shades.push({ id: 'unused-shade', name: 'Unused shade', deletedAt: null });
  catalog.packSizes.push({ id: 'unused-pack', name: 'Unused pack', deletedAt: null });
  catalog.products.push({ id: 'deleted-product', name: 'Deleted product', deletedAt: '2026-11-28T12:00:00Z', variants: [{ quality: null, shades: [], packSizes: ['Unused pack'] }] });
  show(catalog);
  expect(await screen.findByRole('combobox', { name: 'Product 1' })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: /Awaiting Configuration|Deleted product/ })).not.toBeInTheDocument();
  await chooseProduct('BASE COAT PRIMER [BCP]');
  const qualityPicker = screen.getByRole('combobox', { name: 'Quality' });
  expect(within(qualityPicker).getAllByRole('option').map(option => option.textContent)).toEqual(['Choose a quality', 'PRIMER', 'COLOUR']);
  await chooseQuality('COLOUR');
  expect(within(screen.getByRole('combobox', { name: 'Shade' })).getAllByRole('option').map(option => option.textContent)).toEqual(['Choose an option', 'PRIMER', 'Aquamarine']);
  expect(screen.getByRole('radio', { name: '20ltr Bucket' })).toBeInTheDocument();
  expect(screen.queryByRole('radio', { name: /4 L|10Kgs|Unused pack/ })).not.toBeInTheDocument();
  expect(screen.queryByText('Unused quality')).not.toBeInTheDocument();
  expect(screen.queryByText('Unused shade')).not.toBeInTheDocument();
  await chooseProduct('PARCON IWC+');
  expect(screen.queryByRole('combobox', { name: /Quality|Shade/ })).not.toBeInTheDocument();
  expect(screen.getByRole('radio', { name: '10Kgs' })).toBeInTheDocument();
  expect(screen.queryByRole('radio', { name: '20ltr Bucket' })).not.toBeInTheDocument();
  expect(screen.getByRole('spinbutton', { name: 'Number of packs' })).toBeInTheDocument();
});

test.each(['shade', 'pack', 'quality'] as const)('configured products remain unavailable after their required %s choices are removed', async removed => {
  show({
    ...fixture,
    products: fixture.products.filter(product => product.id === 'bcp'),
    ...(removed === 'shade' ? { shades: [] } : removed === 'quality' ? { qualities: [] } : { packSizes: fixture.packSizes.filter(pack => pack.name === '10Kgs') }),
  });
  expect(await screen.findByText(/catalogue is being prepared/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Review' })).toBeDisabled();
  expect(createOrder).not.toHaveBeenCalled();
});

test('shades and pack sizes appear before quality and remain selected when quality changes', async () => {
  show();
  await chooseProduct('BASE COAT PRIMER [BCP]');
  expect(screen.getByRole('combobox', { name: 'Quality' })).toHaveValue('');
  expect(screen.getByRole('spinbutton', { name: 'Number of packs' })).toBeInTheDocument();
  expect(screen.queryByText('Choose a quality to see its pack sizes and shades.')).not.toBeInTheDocument();
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Shade' }), 'Aquamarine');
  await userEvent.click(screen.getByRole('radio', { name: '20ltr Bucket' }));
  await chooseQuality('COLOUR');
  await chooseQuality('PRIMER');
  expect(screen.getByRole('combobox', { name: 'Shade' })).toHaveValue('Aquamarine');
  expect(screen.getByRole('radio', { name: '20ltr Bucket' })).toHaveAttribute('aria-checked', 'true');
  expect(screen.getByRole('radio', { name: '1ltr x6pc Box' })).toBeInTheDocument();
  await chooseProduct('Aluminum Paint');
  expect(screen.getByRole('combobox', { name: /Quality/ })).toHaveValue('');
  expect(screen.queryByRole('combobox', { name: 'Shade' })).not.toBeInTheDocument();
  expect(screen.getByRole('radio', { name: '200ml x20pc box' })).toHaveAttribute('aria-checked', 'false');
});

test('quality is still required while product-level shade and packing choices can be selected first', async () => {
  show();
  await chooseProduct('BASE COAT PRIMER [BCP]');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Shade' }), 'Aquamarine');
  await userEvent.click(screen.getByRole('radio', { name: '20ltr Bucket' }));
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  expect(screen.getByText('Step 1 of 2: add products')).toBeInTheDocument();
  expect(screen.getByText('Choose a quality available for this product.')).toBeInTheDocument();
  expect(createOrder).not.toHaveBeenCalled();
  await chooseQuality('PRIMER');
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  await reviewOrder();
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await waitFor(() => expect(createOrder).toHaveBeenCalledOnce());
  expect(vi.mocked(createOrder).mock.calls[0][0].items).toEqual([{ product: 'BASE COAT PRIMER [BCP]', quality: 'PRIMER', shade: 'Aquamarine', packSize: '20ltr Bucket', quantity: 1 }]);
});

test('admin option changes refresh the current product and stale choices cannot reach review', async () => {
  show();
  await chooseProduct('BASE COAT PRIMER [BCP]');
  await chooseQuality('COLOUR');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Shade' }), 'Aquamarine');
  await userEvent.click(screen.getByRole('radio', { name: '20ltr Bucket' }));
  await userEvent.clear(screen.getByRole('spinbutton', { name: 'Number of packs' }));
  await userEvent.type(screen.getByRole('spinbutton', { name: 'Number of packs' }), '7');
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  const changed = structuredClone(fixture);
  changed.products = changed.products.map(product => product.id === 'bcp'
    ? { ...product, variants: product.variants!.map(variant => ({ ...variant, shades: ['PRIMER'], packSizes: ['4 L'] })) }
    : product);
  await act(async () => { clients.at(-1)!.setQueryData(['catalog'], changed); });
  await waitFor(() => expect(screen.queryByRole('option', { name: 'Aquamarine' })).not.toBeInTheDocument());
  expect(screen.queryByRole('radio', { name: '20ltr Bucket' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  expect(screen.getByText('Step 1 of 2: add products')).toBeInTheDocument();
  expect(createOrder).not.toHaveBeenCalled();
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Shade' }), 'PRIMER');
  await userEvent.click(screen.getByRole('radio', { name: '4 L' }));
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  await reviewOrder();
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await waitFor(() => expect(createOrder).toHaveBeenCalledOnce());
  expect(vi.mocked(createOrder).mock.calls[0][0].items).toEqual([{ product: 'BASE COAT PRIMER [BCP]', quality: 'COLOUR', shade: 'PRIMER', packSize: '4 L', quantity: 7 }]);
});

test('removing a product during review blocks stale submission and returns to its selection', async () => {
  show();
  await chooseProduct('PARCON IWC+');
  await userEvent.click(screen.getByRole('radio', { name: '10Kgs' }));
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  await userEvent.click(screen.getByRole('radio', { name: 'Direct delivery' }));
  await reviewOrder();
  expect(screen.getByText('Step 2 of 2: review')).toBeInTheDocument();
  await act(async () => { clients.at(-1)!.setQueryData(['catalog'], { ...fixture, products: fixture.products.filter(product => product.id !== 'latex') }); });
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  expect(screen.getByText('Step 1 of 2: add products')).toBeInTheDocument();
  expect(screen.queryByRole('spinbutton', { name: 'Number of packs' })).not.toBeInTheDocument();
  expect(createOrder).not.toHaveBeenCalled();
});

test('a removed selected quality is visibly unavailable while the product keeps its other assigned quality', async () => {
  show();
  await chooseProduct('BASE COAT PRIMER [BCP]');
  await chooseQuality('PRIMER');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Shade' }), 'PRIMER');
  await userEvent.click(screen.getByRole('radio', { name: '1ltr x6pc Box' }));
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  await reviewOrder();
  const changed = structuredClone(fixture);
  changed.products = changed.products.map(product => product.id === 'bcp'
    ? { ...product, variants: product.variants!.filter(variant => variant.quality !== 'PRIMER') }
    : product);
  await act(async () => { clients.at(-1)!.setQueryData(['catalog'], changed); });
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  expect(screen.getByText('Step 1 of 2: add products')).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'PRIMER (unavailable)' })).toBeDisabled();
  expect(within(screen.getByRole('region', { name: 'Add products' })).getByText(/Choose a quality available for this product/)).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: '1ltr x6pc Box' })).toHaveAttribute('aria-checked', 'true');
  expect(screen.getByRole('spinbutton', { name: 'Number of packs' })).toBeInTheDocument();
  expect(createOrder).not.toHaveBeenCalled();
  await chooseQuality('COLOUR');
  expect(screen.getByRole('combobox', { name: 'Shade' })).toHaveValue('PRIMER');
  expect(screen.getByRole('radio', { name: '1ltr x6pc Box' })).toHaveAttribute('aria-checked', 'true');
  expect(screen.getByRole('radio', { name: '20ltr Bucket' })).toHaveAttribute('aria-checked', 'false');
  expect(screen.getByRole('spinbutton', { name: 'Number of packs' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Save item' }));
  await reviewOrder();
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await waitFor(() => expect(createOrder).toHaveBeenCalledOnce());
  expect(vi.mocked(createOrder).mock.calls[0][0].items).toEqual([{ product: 'BASE COAT PRIMER [BCP]', quality: 'COLOUR', shade: 'PRIMER', packSize: '1ltr x6pc Box', quantity: 1 }]);
});

test('a product changed to no quality or shade lets the dealer clear stale attributes without losing packs', async () => {
  show();
  await chooseProduct('BASE COAT PRIMER [BCP]');
  await chooseQuality('COLOUR');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Shade' }), 'Aquamarine');
  await addPack('20ltr Bucket', 7);
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  const changed = structuredClone(fixture);
  changed.products = changed.products.map(product => product.id === 'bcp'
    ? { ...product, variants: [{ quality: null, shades: [], packSizes: ['1ltr x6pc Box', '20ltr Bucket'] }] }
    : product);
  await act(async () => { clients.at(-1)!.setQueryData(['catalog'], changed); });
  await reviewOrder();
  expect(screen.getByText('Step 1 of 2: add products')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save item' })).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Quality' })).toHaveValue('COLOUR');
  expect(screen.getByRole('option', { name: 'COLOUR (unavailable)' })).toBeDisabled();
  expect(screen.getByRole('option', { name: 'No quality' })).toHaveValue('');
  expect(screen.getByText('Aquamarine is no longer used for this product.')).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: '20ltr Bucket' })).toHaveAttribute('aria-checked', 'true');
  expect(screen.getByRole('spinbutton', { name: 'Number of packs' })).toHaveValue(7);
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Quality' }), '');
  await userEvent.click(screen.getByRole('button', { name: 'Clear shade' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save item' }));
  expect(screen.getAllByRole('listitem', { name: /^Item \d+$/ })).toHaveLength(1);
  await reviewOrder();
  expect(screen.queryByRole('columnheader', { name: 'Quality' })).not.toBeInTheDocument();
  expect(screen.queryByRole('columnheader', { name: 'Shade' })).not.toBeInTheDocument();
  expect(screen.getByRole('cell', { name: '20ltr Bucket' })).toBeInTheDocument();
  expect(screen.getByRole('cell', { name: '7' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await waitFor(() => expect(createOrder).toHaveBeenCalledOnce());
  expect(vi.mocked(createOrder).mock.calls[0][0].items).toEqual([{ product: 'BASE COAT PRIMER [BCP]', quality: null, shade: null, packSize: '20ltr Bucket', quantity: 7 }]);
});

test('each existing order line can carry a different quality for the same product', async () => {
  show();
  await chooseProduct('BASE COAT PRIMER [BCP]');
  await chooseQuality('COLOUR');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Shade' }), 'Aquamarine');
  await userEvent.click(screen.getByRole('radio', { name: '20ltr Bucket' }));
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  await chooseProduct('BASE COAT PRIMER [BCP]');
  await chooseQuality('PRIMER');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Shade' }), 'PRIMER');
  await userEvent.click(screen.getByRole('radio', { name: '1ltr x6pc Box' }));
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  await reviewOrder();
  expect(screen.getByRole('cell', { name: 'COLOUR' })).toBeInTheDocument();
  expect(screen.getAllByRole('cell', { name: 'PRIMER' })).toHaveLength(2);
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await waitFor(() => expect(createOrder).toHaveBeenCalledOnce());
  expect(vi.mocked(createOrder).mock.calls[0][0].items).toEqual([
    { product: 'BASE COAT PRIMER [BCP]', quality: 'COLOUR', shade: 'Aquamarine', packSize: '20ltr Bucket', quantity: 1 },
    { product: 'BASE COAT PRIMER [BCP]', quality: 'PRIMER', shade: 'PRIMER', packSize: '1ltr x6pc Box', quantity: 1 },
  ]);
});

test('Add clears the next product and its options while preserving added variants and quantities', async () => {
  const { container } = show();
  await chooseProduct('BASE COAT PRIMER [BCP]');
  await chooseQuality('COLOUR');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Shade' }), 'Aquamarine');
  await addPack('20ltr Bucket', 3);
  expect(screen.getByRole('combobox', { name: 'Product 1' })).toHaveValue('');
  expect(screen.queryByRole('combobox', { name: 'Quality' })).not.toBeInTheDocument();
  expect(screen.queryByRole('combobox', { name: 'Shade' })).not.toBeInTheDocument();
  expect(screen.queryByRole('radio', { name: '20ltr Bucket' })).not.toBeInTheDocument();
  expect(screen.queryByRole('spinbutton', { name: 'Number of packs' })).not.toBeInTheDocument();
  expect(addedItem(1)).toHaveTextContent('COLOUR');
  expect(addedItem(1)).toHaveTextContent('Aquamarine');
  expect(addedItem(1)).toHaveTextContent('20ltr Bucket');
  expect(within(addedItem(1)).getByText('3')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Add another (item|shade|product)/ })).not.toBeInTheDocument();
  await chooseProduct('BASE COAT PRIMER [BCP]');
  expect(screen.getByRole('combobox', { name: 'Quality' })).toHaveValue('');
  expect(screen.getByRole('combobox', { name: 'Shade' })).toHaveValue('');
  expect(screen.getByRole('radio', { name: '20ltr Bucket' })).toHaveAttribute('aria-checked', 'false');
  expect(screen.getByRole('spinbutton', { name: 'Number of packs' })).toHaveValue(1);
  await chooseQuality('COLOUR');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Shade' }), 'Aquamarine');
  await addPack('1ltr x6pc Box', 6);
  expect(screen.getByRole('combobox', { name: 'Product 1' })).toHaveValue('');
  await chooseProduct('BASE COAT PRIMER [BCP]');
  await chooseQuality('PRIMER');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Shade' }), 'PRIMER');
  await addPack('20ltr Bucket', 2);
  expect(screen.getAllByRole('listitem', { name: /^Item \d+$/ })).toHaveLength(3);
  expect(container.querySelector('.summary-bar')).toHaveTextContent('11 packs');
  await userEvent.click(screen.getByRole('radio', { name: 'Direct delivery' }));
  await reviewOrder();
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await waitFor(() => expect(createOrder).toHaveBeenCalledOnce());
  expect(vi.mocked(createOrder).mock.calls[0][0].items).toEqual([
    { product: 'BASE COAT PRIMER [BCP]', quality: 'COLOUR', shade: 'Aquamarine', packSize: '20ltr Bucket', quantity: 3 },
    { product: 'BASE COAT PRIMER [BCP]', quality: 'COLOUR', shade: 'Aquamarine', packSize: '1ltr x6pc Box', quantity: 6 },
    { product: 'BASE COAT PRIMER [BCP]', quality: 'PRIMER', shade: 'PRIMER', packSize: '20ltr Bucket', quantity: 2 },
  ]);
});

test('switching the composer product leaves all committed items intact', async () => {
  show();
  await chooseProduct('PARCON IWC+');
  await addPack('10Kgs', 4);
  await chooseProduct('Interior Emulsion');
  expect(addedItem(1)).toHaveTextContent('10Kgs');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Shade' }), 'Ivory White');
  await addPack('4 L', 2);
  await chooseProduct('Aluminum Paint');
  expect(addedItem(1)).toHaveTextContent('10Kgs');
  expect(addedItem(2)).toHaveTextContent('4 L');
  await userEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  await reviewOrder();
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await waitFor(() => expect(createOrder).toHaveBeenCalledOnce());
  expect(vi.mocked(createOrder).mock.calls[0][0].items).toEqual([
    { product: 'PARCON IWC+', quality: null, shade: null, packSize: '10Kgs', quantity: 4 },
    { product: 'Interior Emulsion', quality: null, shade: 'Ivory White', packSize: '4 L', quantity: 2 },
  ]);
});

test('editing can cancel or replace one committed item and removing another updates the final payload', async () => {
  show();
  await chooseProduct('PARCON IWC+');
  await addPack('10Kgs', 4);
  await chooseProduct('Interior Emulsion');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Shade' }), 'Ivory White');
  await addPack('4 L', 2);
  await userEvent.click(screen.getByRole('button', { name: 'Edit item 1' }));
  expect(screen.getByRole('combobox', { name: 'Product 1' })).toHaveValue('PARCON IWC+');
  expect(screen.getByRole('spinbutton', { name: 'Number of packs' })).toHaveValue(4);
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Number of packs' }), { target: { value: '8' } });
  await userEvent.click(screen.getByRole('button', { name: 'Cancel edit' }));
  expect(addedItem(1)).toHaveTextContent('4');
  await userEvent.click(screen.getByRole('button', { name: 'Edit item 1' }));
  expect(screen.getByRole('spinbutton', { name: 'Number of packs' })).toHaveValue(4);
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Number of packs' }), { target: { value: '9' } });
  await userEvent.click(screen.getByRole('button', { name: 'Save item' }));
  expect(screen.getAllByRole('listitem', { name: /^Item \d+$/ })).toHaveLength(2);
  expect(addedItem(1)).toHaveTextContent('9');
  await userEvent.click(screen.getByRole('button', { name: 'Remove item 2' }));
  expect(screen.queryByRole('button', { name: 'Edit item 2' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('radio', { name: 'Direct delivery' }));
  await reviewOrder();
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await waitFor(() => expect(createOrder).toHaveBeenCalledOnce());
  expect(vi.mocked(createOrder).mock.calls[0][0].items).toEqual([{ product: 'PARCON IWC+', quality: null, shade: null, packSize: '10Kgs', quantity: 9 }]);
});

test('an unadded draft blocks review and never enters totals or the submitted order', async () => {
  const { container } = show();
  await chooseProduct('PARCON IWC+');
  await addPack('10Kgs', 4);
  await chooseProduct('PARCON IWC+');
  await userEvent.click(screen.getByRole('radio', { name: '10Kgs' }));
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Number of packs' }), { target: { value: '7' } });
  expect(container.querySelector('.summary-bar')).toHaveTextContent('4 packs');
  await userEvent.click(screen.getByRole('radio', { name: 'Direct delivery' }));
  await reviewOrder();
  expect(screen.getByText('Step 1 of 2: add products')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Submit order' })).not.toBeInTheDocument();
  expect(screen.getAllByRole('listitem', { name: /^Item \d+$/ })).toHaveLength(1);
  expect(screen.getByText('Click Add to include this selection, or clear it before reviewing your order.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
  await reviewOrder();
  expect(screen.getByText('Step 2 of 2: review')).toBeInTheDocument();
  expect(screen.getByRole('cell', { name: '4' })).toBeInTheDocument();
  expect(screen.queryByRole('cell', { name: '7' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await waitFor(() => expect(createOrder).toHaveBeenCalledOnce());
  expect(vi.mocked(createOrder).mock.calls[0][0].items).toHaveLength(1);
  expect(vi.mocked(createOrder).mock.calls[0][0].items[0].quantity).toBe(4);
});

test('review during an unsaved edit blocks until the edit is saved or cancelled', async () => {
  show();
  await chooseProduct('PARCON IWC+');
  await addPack('10Kgs', 4);
  await userEvent.click(screen.getByRole('button', { name: 'Edit item 1' }));
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Number of packs' }), { target: { value: '8' } });
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  await reviewOrder();
  expect(screen.getByRole('button', { name: 'Save item' })).toBeInTheDocument();
  expect(screen.getByText('Save this item or cancel the edit before reviewing your order.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Submit order' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Cancel edit' }));
  await reviewOrder();
  expect(screen.getByRole('cell', { name: '4' })).toBeInTheDocument();
  expect(screen.queryByRole('cell', { name: '8' })).not.toBeInTheDocument();
});

test.each(['', '0', '1.5', '100001'])('Add rejects invalid pack quantity %j independently of delivery', async quantity => {
  show();
  await chooseProduct('PARCON IWC+');
  await userEvent.click(screen.getByRole('radio', { name: '10Kgs' }));
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Number of packs' }), { target: { value: quantity } });
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  expect(screen.queryByRole('button', { name: 'Edit item 1' })).not.toBeInTheDocument();
  expect(screen.queryByText('Choose a delivery method')).not.toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Add products' }).querySelector('.field-error')).toBeInTheDocument();
  expect(createOrder).not.toHaveBeenCalled();
});

test('Add requires a pack choice while allowing optional quality and shade', async () => {
  show();
  await chooseProduct('PARCON IWC+');
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  expect(screen.queryByRole('button', { name: 'Edit item 1' })).not.toBeInTheDocument();
  await addPack('10Kgs', 100000);
  expect(screen.getByRole('button', { name: 'Edit item 1' })).toBeInTheDocument();
  expect(screen.queryByText('Choose a delivery method')).not.toBeInTheDocument();
});

test('the 200-item cap blocks further additions while still allowing edits and removal', async () => {
  show();
  const product = await screen.findByRole('combobox', { name: 'Product 1' });
  for (let index = 0; index < 200; index++) {
    fireEvent.change(product, { target: { value: 'PARCON IWC+' } });
    fireEvent.click(screen.getByRole('radio', { name: '10Kgs' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
  }
  expect(screen.getAllByRole('listitem', { name: /^Item \d+$/ })).toHaveLength(200);
  await chooseProduct('PARCON IWC+');
  expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
  await userEvent.click(screen.getByRole('button', { name: 'Edit item 200' }));
  expect(screen.getByRole('button', { name: 'Save item' })).toBeEnabled();
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Number of packs' }), { target: { value: '2' } });
  await userEvent.click(screen.getByRole('button', { name: 'Save item' }));
  expect(screen.getAllByRole('listitem', { name: /^Item \d+$/ })).toHaveLength(200);
  await userEvent.click(screen.getByRole('button', { name: 'Remove item 1' }));
  await chooseProduct('PARCON IWC+');
  expect(screen.getByRole('button', { name: 'Add' })).toBeEnabled();
  expect(screen.getAllByRole('listitem', { name: /^Item \d+$/ })).toHaveLength(199);
}, 20000);

test('admin additions and removals refresh the same catalogue used by dealer ordering', async () => {
  let current: CatalogLists = structuredClone(fixture);
  vi.mocked(getCatalog).mockImplementation(async () => current);
  vi.mocked(api).mockImplementation(async () => current);
  vi.mocked(addCatalogItem).mockImplementation(async input => {
    const product = { id: 'admin-new', type: 'product' as const, name: input.name, deletedAt: null, variants: input.variants };
    current = { ...current, products: [...current.products, product] };
    return product;
  });
  vi.mocked(deleteCatalogItem).mockImplementation(async id => {
    current = { ...current, products: current.products.filter(product => product.id !== id) };
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  render(<QueryClientProvider client={client}><ProductsScreen /><NewOrderScreen /></QueryClientProvider>);
  await screen.findByRole('combobox', { name: 'Product 1' });
  const addProduct = screen.getByRole('button', { name: 'Add product' });
  await waitFor(() => expect(addProduct).toBeEnabled());
  await userEvent.click(addProduct);
  await userEvent.type(screen.getByLabelText('Product name'), 'New Range');
  await userEvent.click(screen.getByRole('button', { name: 'Select pack sizes' }));
  await userEvent.click(screen.getByRole('checkbox', { name: '10Kgs' }));
  await userEvent.click(screen.getByRole('button', { name: 'Select pack sizes' }));
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Add product' })).getByRole('button', { name: 'Add product' }));
  expect(addCatalogItem).toHaveBeenCalledExactlyOnceWith({ type: 'product', name: 'New Range', variants: [{ quality: null, shades: [], packSizes: ['10Kgs'] }] });
  expect(await screen.findByRole('option', { name: 'New Range' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Delete New Range' }));
  expect(deleteCatalogItem).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(screen.queryByRole('option', { name: 'New Range' })).not.toBeInTheDocument());
  expect(deleteCatalogItem).toHaveBeenCalledExactlyOnceWith('admin-new');
});


test('transport choices load only for Transport, with a clear loading state and no automatic selection', async () => {
  let resolveOptions!: (value: { transports: TransportChoice[] }) => void;
  const pending = new Promise<{ transports: TransportChoice[] }>(resolve => { resolveOptions = resolve; });
  show(fixture, () => pending);
  await chooseProduct('PARCON IWC+');
  expect(vi.mocked(api).mock.calls.some(([path]) => path === '/api/transports/options')).toBe(false);
  await userEvent.click(screen.getByRole('radio', { name: 'Direct delivery' }));
  expect(screen.queryByRole('combobox', { name: 'Transport company' })).not.toBeInTheDocument();
  expect(vi.mocked(api).mock.calls.some(([path]) => path === '/api/transports/options')).toBe(false);
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  expect(screen.getByRole('combobox', { name: 'Transport company' })).toBeDisabled();
  expect(screen.getByText('Loading transports…')).toBeInTheDocument();
  await act(async () => { resolveOptions({ transports: transportChoices }); });
  const dropdown = screen.getByRole('combobox', { name: 'Transport company' });
  await waitFor(() => expect(dropdown).toBeEnabled());
  expect(dropdown).toHaveValue('');
  expect(within(dropdown).getAllByRole('option').map(option => option.textContent)).toEqual(['Choose a transport', 'Kolkata Roadways', 'Eastern Carriers']);
});

test('Transport requires a choice, reviews its name, submits its ID and clears it for another order', async () => {
  show();
  await chooseProduct('PARCON IWC+');
  await addPack('10Kgs', 3);
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  await reviewOrder(false);
  expect(screen.getByText('Step 1 of 2: add products')).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Transport company' })).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByText('Choose a transport', { selector: '.field-error' })).toBeInTheDocument();
  expect(createOrder).not.toHaveBeenCalled();
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Transport company' }), transportChoices[1].id);
  await reviewOrder(false);
  expect(screen.getByText('Step 2 of 2: review')).toBeInTheDocument();
  expect(screen.getByText('Eastern Carriers')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await waitFor(() => expect(createOrder).toHaveBeenCalledOnce());
  expect(vi.mocked(createOrder).mock.calls[0][0]).toMatchObject({ transportId: transportChoices[1].id, deliveryType: 'transport', deliveryAddress: null, items: [{ product: 'PARCON IWC+', quantity: 3 }] });
  await userEvent.click(await screen.findByRole('button', { name: 'New order' }));
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Transport company' })).toBeEnabled());
  expect(screen.getByRole('combobox', { name: 'Transport company' })).toHaveValue('');
});

test('switching to Direct clears the transport while retaining items and remarks', async () => {
  show();
  await chooseProduct('PARCON IWC+');
  await addPack('10Kgs', 2);
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  await userEvent.type(screen.getByLabelText('Remark (optional)'), 'Keep the packs together.');
  await reviewOrder();
  await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
  await userEvent.click(screen.getByRole('radio', { name: 'Direct delivery' }));
  expect(screen.queryByRole('combobox', { name: 'Transport company' })).not.toBeInTheDocument();
  expect(screen.getByLabelText('Remark (optional)')).toHaveValue('Keep the packs together.');
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Transport company' })).toBeEnabled());
  expect(screen.getByRole('combobox', { name: 'Transport company' })).toHaveValue('');
  await userEvent.click(screen.getByRole('radio', { name: 'Direct delivery' }));
  await reviewOrder();
  expect(screen.queryByText('Transport company')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await waitFor(() => expect(createOrder).toHaveBeenCalledOnce());
  expect(vi.mocked(createOrder).mock.calls[0][0]).toMatchObject({ deliveryType: 'direct_delivery', transportId: null, deliveryAddress: null, remark: 'Keep the packs together.', items: [{ product: 'PARCON IWC+', quantity: 2 }] });
});

test('failed transport loading offers retry and preserves the selected items and remarks', async () => {
  const loadTransports = vi.fn().mockRejectedValueOnce(new Error('Directory offline')).mockResolvedValue({ transports: transportChoices });
  show(fixture, loadTransports);
  await chooseProduct('PARCON IWC+');
  await addPack('10Kgs', 4);
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  await userEvent.type(screen.getByLabelText('Remark (optional)'), 'Keep the packs together.');
  await screen.findByText('Could not load transports. Please try again.');
  await reviewOrder(false);
  expect(screen.getByText('Load the available transports before continuing.')).toBeInTheDocument();
  expect(createOrder).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Retry loading transports' }));
  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Transport company' })).toBeEnabled());
  expect(loadTransports).toHaveBeenCalledTimes(2);
  expect(screen.getByLabelText('Remark (optional)')).toHaveValue('Keep the packs together.');
  expect(within(addedItem(1)).getByText('4')).toBeInTheDocument();
  await reviewOrder();
  expect(screen.getByText('Step 2 of 2: review')).toBeInTheDocument();
});

test('an empty transport directory explains how to proceed and prevents a Transport order', async () => {
  show(fixture, async () => ({ transports: [] }));
  await chooseProduct('PARCON IWC+');
  await addPack('10Kgs');
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  await screen.findByText('No transports are available. Contact your admin.');
  expect(screen.getByRole('combobox', { name: 'Transport company' })).toBeDisabled();
  await reviewOrder(false);
  expect(screen.getByText('Step 1 of 2: add products')).toBeInTheDocument();
  expect(createOrder).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('radio', { name: 'Direct delivery' }));
  await reviewOrder(false);
  expect(screen.getByText('Step 2 of 2: review')).toBeInTheDocument();
});

test('focus refresh rejects a transport removed from the active choices without losing the order', async () => {
  const loadTransports = vi.fn().mockResolvedValueOnce({ transports: transportChoices }).mockResolvedValue({ transports: [transportChoices[1]] });
  show(fixture, loadTransports);
  await chooseProduct('PARCON IWC+');
  await addPack('10Kgs', 5);
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  await userEvent.type(screen.getByLabelText('Remark (optional)'), 'Keep the packs together.');
  await reviewOrder();
  await act(async () => { focusManager.setFocused(false); focusManager.setFocused(true); });
  await waitFor(() => expect(loadTransports).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.getByText('Selected transport (unavailable)')).toBeInTheDocument());
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  expect(screen.getByText('Step 1 of 2: add products')).toBeInTheDocument();
  expect(screen.getByText('This transport is no longer available. Choose another transport.')).toBeInTheDocument();
  expect(createOrder).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Remark (optional)')).toHaveValue('Keep the packs together.');
  expect(within(addedItem(1)).getByText('5')).toBeInTheDocument();
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Transport company' }), transportChoices[1].id);
  await reviewOrder(false);
  expect(screen.getByText('Eastern Carriers')).toBeInTheDocument();
});

test('a transport made unavailable during submission refreshes choices and preserves the complete draft', async () => {
  const loadTransports = vi.fn().mockResolvedValueOnce({ transports: transportChoices }).mockResolvedValue({ transports: [transportChoices[1]] });
  show(fixture, loadTransports);
  vi.mocked(createOrder).mockRejectedValueOnce(new ApiError('transport_unavailable', 400, 'This transport is no longer available. Choose another transport.', { transportId: 'Choose an active transport.' }));
  await chooseProduct('PARCON IWC+');
  await addPack('10Kgs', 7);
  await userEvent.click(screen.getByRole('radio', { name: 'Transport' }));
  await userEvent.type(screen.getByLabelText('Remark (optional)'), 'Keep the packs together.');
  await reviewOrder();
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await screen.findByText('Choose an active transport.');
  await waitFor(() => expect(loadTransports).toHaveBeenCalledTimes(2));
  expect(screen.getByText('Step 1 of 2: add products')).toBeInTheDocument();
  expect(screen.getByLabelText('Remark (optional)')).toHaveValue('Keep the packs together.');
  expect(within(addedItem(1)).getByText('7')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Transport company' })).toBeEnabled());
  expect(screen.getByRole('option', { name: 'Selected transport (unavailable)' })).toBeDisabled();
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Transport company' }), transportChoices[1].id);
  await reviewOrder(false);
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await waitFor(() => expect(createOrder).toHaveBeenCalledTimes(2));
  expect(vi.mocked(createOrder).mock.calls[1][0]).toMatchObject({ transportId: transportChoices[1].id, deliveryAddress: null, remark: 'Keep the packs together.', items: [{ product: 'PARCON IWC+', quantity: 7 }] });
});


test('all added-product tiles stay above the entry form while their edit and remove actions still work', async () => {
  show();
  await chooseProduct('PARCON IWC+');
  await addPack('10Kgs', 2);
  await chooseProduct('Aluminum Paint');
  await chooseQuality('Premium');
  await addPack('200ml x20pc box', 3);

  const entry = screen.getByRole('region', { name: 'Add products' });
  for (const name of ['PARCON IWC+ added items', 'Aluminum Paint added items']) {
    const tile = screen.getByRole('region', { name });
    expect(tile.compareDocumentPosition(entry) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
  expect(screen.getByRole('combobox', { name: 'Product 1' })).toHaveValue('');

  await userEvent.click(screen.getByRole('button', { name: 'Edit item 1' }));
  expect(screen.getByRole('combobox', { name: 'Product 1' })).toHaveValue('PARCON IWC+');
  expect(screen.getByRole('spinbutton', { name: 'Number of packs' })).toHaveValue(2);
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Number of packs' }), { target: { value: '7' } });
  await userEvent.click(screen.getByRole('button', { name: 'Save item' }));
  expect(within(addedItem(1)).getByText('7')).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Remove item 2' }));
  expect(screen.queryByRole('region', { name: 'Aluminum Paint added items' })).not.toBeInTheDocument();
  expect(addedItem(1).compareDocumentPosition(entry) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Remove item 1' }));
  expect(screen.queryByRole('region', { name: 'Added items' })).not.toBeInTheDocument();
  expect(entry).toBeInTheDocument();
  await chooseProduct('PARCON IWC+');
  await addPack('10Kgs', 4);
  expect(within(addedItem(1)).getByText('4')).toBeInTheDocument();
  expect(addedItem(1).compareDocumentPosition(entry) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});


test.each(['Direct delivery', 'Transport'])('%s orders review and submit without collecting an address', async delivery => {
  show();
  await chooseProduct('PARCON IWC+');
  await addPack('10Kgs', 6);
  await userEvent.click(screen.getByRole('radio', { name: delivery }));
  expectNoAddressEntry();
  await reviewOrder();
  expect(screen.getByText('Step 2 of 2: review')).toBeInTheDocument();
  expectNoAddressEntry();
  expect(vi.mocked(api).mock.calls.some(([path]) => path.startsWith('/api/address/'))).toBe(false);
  await userEvent.click(screen.getByRole('button', { name: 'Submit order' }));
  await waitFor(() => expect(createOrder).toHaveBeenCalledOnce());
  expect(vi.mocked(createOrder).mock.calls[0][0]).toMatchObject({
    deliveryType: delivery === 'Transport' ? 'transport' : 'direct_delivery',
    transportId: delivery === 'Transport' ? transportChoices[0].id : null,
    deliveryAddress: null,
    items: [{ product: 'PARCON IWC+', quality: null, shade: null, packSize: '10Kgs', quantity: 6 }],
  });
});
