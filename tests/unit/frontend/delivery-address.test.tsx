import { useState } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@frontend/api-client/client';
import { DeliveryAddressForm } from '@frontend/components/orders/DeliveryAddressForm';
import { INDIA_STATES, type PincodeLookup } from '@shared/india-address';
import type { DeliveryAddress } from '@shared/types';

vi.mock('@frontend/api-client/client', () => ({ api: vi.fn() }));

const emptyAddress: DeliveryAddress = { line1: '', line2: '', pincode: '', city: '', state: '', country: 'IN' };
const kolkata: PincodeLookup = { pincode: '700001', state: 'West Bengal', district: 'Kolkata', localities: ['Barabazar'] };

function Harness({ initial = emptyAddress, fields = {} }: { initial?: DeliveryAddress; fields?: Record<string, string> }) {
  const [value, setValue] = useState(initial);
  return <DeliveryAddressForm value={value} onChange={patch => setValue(current => ({ ...current, ...patch }))} fields={fields} />;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

afterEach(() => { cleanup(); vi.resetAllMocks(); });

test('the India-only address form offers every state and union territory with accessible errors', () => {
  render(<Harness fields={{ 'deliveryAddress.line1': 'Enter address line 1', 'deliveryAddress.pincode': 'Enter a valid 6-digit Indian PIN code' }} />);
  expect(screen.getByRole('group', { name: 'Final destination' })).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'State / Union Territory' })).toHaveValue('');
  expect(screen.getAllByRole('option')).toHaveLength(INDIA_STATES.length + 1);
  expect(screen.getByLabelText('Address line 1')).toBeRequired();
  expect(screen.getByLabelText('Address line 1')).toHaveAccessibleDescription('Enter address line 1');
  expect(screen.getByLabelText('Address line 1')).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByLabelText(/Address line 2/)).not.toBeRequired();
  expect(screen.getByLabelText('PIN code')).toHaveAccessibleDescription('Enter a valid 6-digit Indian PIN code');
  expect(screen.queryByLabelText(/Country/)).not.toBeInTheDocument();
});

test('a complete PIN fills the state without treating its district or post office as the city', async () => {
  vi.mocked(api).mockResolvedValue(kolkata);
  render(<Harness initial={{ ...emptyAddress, city: 'My town' }} />);
  fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '70000' } });
  expect(api).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '700001' } });
  await waitFor(() => expect(screen.getByLabelText('State / Union Territory')).toHaveValue('West Bengal'));
  expect(api).toHaveBeenCalledExactlyOnceWith('/api/address/pincode?pincode=700001', { signal: expect.any(AbortSignal) });
  expect(screen.getByLabelText('City / town')).toHaveValue('My town');
  await userEvent.clear(screen.getByLabelText('City / town'));
  await userEvent.type(screen.getByLabelText('City / town'), 'Kolkata');
  expect(screen.getByLabelText('City / town')).toHaveValue('Kolkata');
  expect(api).toHaveBeenCalledOnce();
});

test('a manual state choice made during lookup is retained when the reply arrives', async () => {
  const lookup = deferred<PincodeLookup>();
  vi.mocked(api).mockReturnValue(lookup.promise);
  render(<Harness />);
  fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '700001' } });
  expect(screen.getByRole('status')).toHaveTextContent('Looking up PIN code');
  await userEvent.selectOptions(screen.getByLabelText('State / Union Territory'), 'Assam');
  await act(async () => { lookup.resolve(kolkata); });
  expect(screen.getByLabelText('State / Union Territory')).toHaveValue('Assam');
});

test('changing PIN aborts the old request and ignores its late response', async () => {
  const first = deferred<PincodeLookup>();
  const second = deferred<PincodeLookup>();
  vi.mocked(api).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const { unmount } = render(<Harness />);
  fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '700001' } });
  const firstSignal = vi.mocked(api).mock.calls[0][1]!.signal!;
  fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '110001' } });
  expect(firstSignal.aborted).toBe(true);
  await act(async () => { second.resolve({ pincode: '110001', state: 'Delhi', district: 'New Delhi', localities: [] }); });
  expect(screen.getByLabelText('State / Union Territory')).toHaveValue('Delhi');
  await act(async () => { first.resolve(kolkata); });
  expect(screen.getByLabelText('State / Union Territory')).toHaveValue('Delhi');
  expect(screen.getByLabelText('City / town')).toHaveValue('');
  const secondSignal = vi.mocked(api).mock.calls[1][1]!.signal!;
  unmount();
  expect(secondSignal.aborted).toBe(true);
});

test('failed lookup leaves city and state available for manual entry', async () => {
  vi.mocked(api).mockRejectedValue(new Error('Service unavailable'));
  render(<Harness />);
  fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '700001' } });
  await screen.findByText(/Enter your city \/ town and state manually/);
  await userEvent.type(screen.getByLabelText('City / town'), 'Kolkata');
  await userEvent.selectOptions(screen.getByLabelText('State / Union Territory'), 'West Bengal');
  expect(screen.getByLabelText('City / town')).toHaveValue('Kolkata');
  expect(screen.getByLabelText('State / Union Territory')).toHaveValue('West Bengal');
});

test('editing an existing PIN clears the old state and an incomplete or invalid PIN does not trigger lookup', async () => {
  render(<Harness initial={{ ...emptyAddress, pincode: '700001', city: 'Kolkata', state: 'West Bengal' }} />);
  expect(api).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '70000' } });
  expect(screen.getByLabelText('State / Union Territory')).toHaveValue('');
  expect(screen.getByLabelText('City / town')).toHaveValue('Kolkata');
  fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '000001' } });
  expect(api).not.toHaveBeenCalled();
});


test('the shared address fields support profile labels, optional values and profile error paths', () => {
  render(<DeliveryAddressForm value={emptyAddress} onChange={() => {}} fields={{ 'address.city': 'Enter a city or town' }} fieldPrefix="address" heading="Address (optional)" description="Account address in India." required={false} />);
  expect(screen.getByRole('group', { name: 'Address (optional)' })).toBeInTheDocument();
  expect(screen.getByLabelText('Address line 1')).not.toBeRequired();
  expect(screen.getByLabelText('City / town')).toHaveAccessibleDescription('Enter a city or town');
  expect(screen.queryByText(/where this order should be delivered/)).not.toBeInTheDocument();
});

test('disabling the address form aborts an in-flight PIN lookup and ignores its late result', async () => {
  const lookup = deferred<PincodeLookup>();
  vi.mocked(api).mockReturnValue(lookup.promise);
  const changed = vi.fn();
  const { rerender } = render(<DeliveryAddressForm value={emptyAddress} onChange={changed} fields={{}} />);
  fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '700001' } });
  const signal = vi.mocked(api).mock.calls[0][1]!.signal!;
  rerender(<DeliveryAddressForm value={{ ...emptyAddress, pincode: '700001' }} onChange={changed} fields={{}} disabled />);
  expect(signal.aborted).toBe(true);
  expect(screen.getByLabelText('Address line 1')).toBeDisabled();
  expect(screen.getByLabelText('State / Union Territory')).toBeDisabled();
  await act(async () => { lookup.resolve(kolkata); });
  expect(changed).toHaveBeenCalledExactlyOnceWith({ pincode: '700001', state: '' });
});

test('clearing a parent-controlled address clears the old PIN lookup hint', async () => {
  vi.mocked(api).mockResolvedValue(kolkata);
  function ResetHarness() {
    const [value, setValue] = useState(emptyAddress);
    return <><DeliveryAddressForm value={value} onChange={patch => setValue(current => ({ ...current, ...patch }))} fields={{}} /><button onClick={() => setValue(emptyAddress)}>Clear address</button></>;
  }
  render(<ResetHarness />);
  fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '700001' } });
  await screen.findByText(/State found from the PIN code/);
  await userEvent.click(screen.getByRole('button', { name: 'Clear address' }));
  expect(screen.queryByText(/State found from the PIN code/)).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Enter a 6-digit PIN code');
});
