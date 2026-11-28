import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { TransportForm } from '@frontend/components/admin/TransportForm';
import TransportsScreen from '@frontend/screens/admin/TransportsScreen';
import { createTransport, deleteTransport, listTransports, updateTransport } from '@frontend/api-client/transports';
import type { TransportListItem } from '@shared/api-types';

vi.mock('@frontend/api-client/transports', () => ({ createTransport: vi.fn(), deleteTransport: vi.fn(), listTransports: vi.fn(), updateTransport: vi.fn() }));
const roadways: TransportListItem = { id: 't1', name: 'Shree Roadways', contactPerson: 'Ramesh Kumar', phone: '9876543210', isActive: true, createdAt: '2026-11-28T10:00:00Z', deletedAt: null };
const inactive: TransportListItem = { ...roadways, id: 't2', name: 'Eastern Transport', contactPerson: 'Anita Shah', phone: '9123456789', isActive: false };
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
beforeEach(() => { vi.mocked(listTransports).mockResolvedValue([roadways, inactive]); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(yes => { resolve = yes; });
  return { promise, resolve };
}

async function loadedScreen() {
  render(<TransportsScreen />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Add transport' })).toBeEnabled());
}

test('transport form follows the requested field order and defaults active', () => {
  render(<TransportForm onSaved={() => {}} />);
  const fields = [screen.getByLabelText('Transport name'), screen.getByLabelText(/Contact person name/), screen.getByLabelText(/Phone/), screen.getByRole('switch', { name: 'Transport status' })];
  fields.slice(1).forEach((field, index) => expect(fields[index].compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy());
  expect(fields[3]).toHaveAttribute('aria-checked', 'true');
});

test('transport name is required and an entered phone must contain enough digits', async () => {
  render(<TransportForm onSaved={() => {}} />);
  await userEvent.type(screen.getByLabelText(/Phone/), '123');
  await userEvent.click(screen.getByRole('button', { name: 'Add transport' }));
  expect(screen.getByText('Transport name is required')).toBeInTheDocument();
  expect(screen.getByLabelText(/Phone/)).toHaveAttribute('aria-invalid', 'true');
  expect(createTransport).not.toHaveBeenCalled();
});

test('a transport can be created with only its name and optional blank values become null', async () => {
  vi.mocked(createTransport).mockResolvedValue(roadways);
  const saved = vi.fn();
  render(<TransportForm onSaved={saved} />);
  await userEvent.type(screen.getByLabelText('Transport name'), '  Shree   Roadways  ');
  await userEvent.click(screen.getByRole('button', { name: 'Add transport' }));
  expect(createTransport).toHaveBeenCalledWith({ name: 'Shree Roadways', contactPerson: null, phone: null, isActive: true });
  expect(saved).toHaveBeenCalledWith(roadways);
  expect(screen.getByLabelText('Transport name')).toHaveValue('');
});

test('an admin can add an inactive transport with a contact and phone', async () => {
  vi.mocked(createTransport).mockResolvedValue(inactive);
  render(<TransportForm onSaved={() => {}} />);
  await userEvent.type(screen.getByLabelText('Transport name'), 'Eastern Transport');
  await userEvent.type(screen.getByLabelText(/Contact person name/), 'Anita Shah');
  await userEvent.type(screen.getByLabelText(/Phone/), '9123456789');
  await userEvent.click(screen.getByRole('switch'));
  await userEvent.click(screen.getByRole('button', { name: 'Add transport' }));
  expect(createTransport).toHaveBeenCalledWith({ name: 'Eastern Transport', contactPerson: 'Anita Shah', phone: '9123456789', isActive: false });
  expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
});

test('editing preloads transport details and permits clearing optional fields', async () => {
  vi.mocked(updateTransport).mockResolvedValue({ ...roadways, contactPerson: null, phone: null });
  render(<TransportForm transport={roadways} onSaved={() => {}} />);
  expect(screen.getByLabelText('Transport name')).toHaveValue('Shree Roadways');
  await userEvent.clear(screen.getByLabelText(/Contact person name/));
  await userEvent.clear(screen.getByLabelText(/Phone/));
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(updateTransport).toHaveBeenCalledWith('t1', { name: 'Shree Roadways', contactPerson: null, phone: null, isActive: true });
});

test('duplicate-name errors remain inline and preserve entered details for correction', async () => {
  vi.mocked(createTransport).mockRejectedValue(Object.assign(new Error('A transport with this name already exists.'), { fields: { name: 'Choose another transport name.' } }));
  render(<TransportForm onSaved={() => {}} />);
  await userEvent.type(screen.getByLabelText('Transport name'), 'Shree Roadways');
  await userEvent.click(screen.getByRole('button', { name: 'Add transport' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('A transport with this name already exists.');
  expect(screen.getByLabelText('Transport name')).toHaveValue('Shree Roadways');
  expect(screen.getByLabelText('Transport name')).toHaveAccessibleDescription('Choose another transport name.');
});

test('the directory searches contact or phone and filters active and inactive transports', async () => {
  await loadedScreen();
  const table = screen.getByRole('table');
  expect(within(table).getAllByRole('row')).toHaveLength(3);
  const search = screen.getByRole('searchbox', { name: 'Search transports' });
  await userEvent.type(search, 'Anita');
  expect(within(screen.getByRole('table')).getByText('Eastern Transport')).toBeInTheDocument();
  expect(screen.queryByRole('switch', { name: 'Status for Shree Roadways' })).not.toBeInTheDocument();
  await userEvent.clear(search);
  await userEvent.type(search, '9876543210');
  expect(within(screen.getByRole('table')).getByText('Shree Roadways')).toBeInTheDocument();
  await userEvent.clear(search);
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Transport status filter' }), 'inactive');
  expect(screen.getAllByRole('switch', { name: 'Status for Eastern Transport' })).toHaveLength(2);
  expect(screen.queryByRole('switch', { name: 'Status for Shree Roadways' })).not.toBeInTheDocument();
});

test('adding a transport updates the directory without a second list request', async () => {
  vi.mocked(createTransport).mockResolvedValue({ ...roadways, id: 't3', name: 'New Roadways' });
  await loadedScreen();
  const add = screen.getByRole('button', { name: 'Add transport' });
  await userEvent.click(add);
  const dialog = screen.getByRole('dialog', { name: 'Add transport' });
  await userEvent.type(within(dialog).getByLabelText('Transport name'), 'New Roadways');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Add transport' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(add).toHaveFocus();
  expect(await screen.findByRole('status')).toHaveTextContent('New Roadways added.');
  expect(within(screen.getByRole('table')).getByText('New Roadways')).toBeInTheDocument();
  expect(listTransports).toHaveBeenCalledOnce();
});

test('editing from the directory saves changes and closes the dialog', async () => {
  vi.mocked(updateTransport).mockResolvedValue({ ...roadways, name: 'Updated Roadways' });
  await loadedScreen();
  await userEvent.click(screen.getAllByRole('button', { name: 'Edit Shree Roadways' })[0]);
  const dialog = screen.getByRole('dialog', { name: 'Edit Shree Roadways' });
  await userEvent.clear(within(dialog).getByLabelText('Transport name'));
  await userEvent.type(within(dialog).getByLabelText('Transport name'), 'Updated Roadways');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(within(screen.getByRole('table')).getByText('Updated Roadways')).toBeInTheDocument();
});

test('status switches deactivate and reactivate transports without changing their details', async () => {
  vi.mocked(updateTransport).mockResolvedValueOnce({ ...roadways, isActive: false }).mockResolvedValueOnce(roadways);
  await loadedScreen();
  await userEvent.click(screen.getAllByRole('switch', { name: 'Status for Shree Roadways' })[0]);
  expect(updateTransport).toHaveBeenNthCalledWith(1, 't1', { isActive: false });
  await waitFor(() => expect(screen.getAllByRole('switch', { name: 'Status for Shree Roadways' })[0]).toHaveAttribute('aria-checked', 'false'));
  await userEvent.click(screen.getAllByRole('switch', { name: 'Status for Shree Roadways' })[0]);
  expect(updateTransport).toHaveBeenNthCalledWith(2, 't1', { isActive: true });
  await waitFor(() => expect(screen.getAllByRole('switch', { name: 'Status for Shree Roadways' })[0]).toHaveAttribute('aria-checked', 'true'));
});

test('failed status updates show an error and retain the current transport state', async () => {
  vi.mocked(updateTransport).mockRejectedValue(new Error('Status could not be saved.'));
  await loadedScreen();
  await userEvent.click(screen.getAllByRole('switch', { name: 'Status for Shree Roadways' })[0]);
  expect(await screen.findByRole('alert')).toHaveTextContent('Status could not be saved.');
  expect(screen.getAllByRole('switch', { name: 'Status for Shree Roadways' })[0]).toHaveAttribute('aria-checked', 'true');
});

test('deletion requires confirmation and removes only the chosen transport', async () => {
  vi.mocked(deleteTransport).mockResolvedValue(undefined);
  await loadedScreen();
  await userEvent.click(screen.getAllByRole('button', { name: 'Delete Shree Roadways' })[0]);
  expect(deleteTransport).not.toHaveBeenCalled();
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
  expect(deleteTransport).not.toHaveBeenCalled();
  await userEvent.click(screen.getAllByRole('button', { name: 'Delete Shree Roadways' })[0]);
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
  expect(deleteTransport).toHaveBeenCalledExactlyOnceWith('t1');
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.queryByRole('switch', { name: 'Status for Shree Roadways' })).not.toBeInTheDocument();
  expect(screen.getAllByRole('switch', { name: 'Status for Eastern Transport' })).toHaveLength(2);
});

test('a failed delete keeps the confirmation open and the transport available', async () => {
  vi.mocked(deleteTransport).mockRejectedValue(new Error('Delete could not be saved.'));
  await loadedScreen();
  await userEvent.click(screen.getAllByRole('button', { name: 'Delete Shree Roadways' })[0]);
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Delete could not be saved.');
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(screen.getAllByRole('switch', { name: 'Status for Shree Roadways' })).toHaveLength(2);
});

test('retrying a failed list load blocks mutations until the latest list arrives', async () => {
  const retry = deferred<TransportListItem[]>();
  vi.mocked(listTransports).mockRejectedValueOnce(new Error('Transports could not be loaded.')).mockReturnValueOnce(retry.promise);
  render(<TransportsScreen />);
  await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));
  expect(screen.getByRole('button', { name: 'Add transport' })).toBeDisabled();
  expect(screen.queryByLabelText('Transport name')).not.toBeInTheDocument();
  expect(createTransport).not.toHaveBeenCalled();
  await act(async () => { retry.resolve([roadways]); });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Add transport' })).toBeEnabled());
  expect(screen.getAllByRole('switch', { name: 'Status for Shree Roadways' })[0]).toBeEnabled();
});

test('all transport controls stay disabled while a status change is being saved', async () => {
  const update = deferred<TransportListItem>();
  vi.mocked(updateTransport).mockReturnValue(update.promise);
  await loadedScreen();
  await userEvent.click(screen.getAllByRole('switch', { name: 'Status for Shree Roadways' })[0]);
  expect(screen.getByRole('button', { name: 'Add transport' })).toBeDisabled();
  expect(screen.getAllByRole('switch', { name: 'Status for Eastern Transport' })[0]).toBeDisabled();
  expect(screen.getAllByRole('button', { name: 'Edit Shree Roadways' })[0]).toBeDisabled();
  await act(async () => { update.resolve({ ...roadways, isActive: false }); });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Add transport' })).toBeEnabled());
});


test.each(['03312345678', '+91 (33) 2345-6789'])('transport phone accepts a landline or international number: %s', async phone => {
  vi.mocked(createTransport).mockResolvedValue({ ...roadways, phone });
  render(<TransportForm onSaved={() => {}} />);
  await userEvent.type(screen.getByLabelText('Transport name'), 'Shree Roadways');
  await userEvent.type(screen.getByLabelText(/Phone/), phone);
  expect(screen.getByLabelText(/Phone/)).toHaveValue(phone);
  expect(screen.getByLabelText(/Phone/)).toHaveAttribute('maxlength', '30');
  await userEvent.click(screen.getByRole('button', { name: 'Add transport' }));
  expect(createTransport).toHaveBeenCalledWith({ name: 'Shree Roadways', contactPerson: null, phone, isActive: true });
});

test('transport call links omit formatting while preserving a leading country-code plus', async () => {
  vi.mocked(listTransports).mockResolvedValue([{ ...roadways, phone: '+91 (33) 2345-6789' }, { ...inactive, phone: '(033) 2345-6789' }]);
  await loadedScreen();
  expect(screen.getAllByRole('link', { name: '+91 (33) 2345-6789' }).every(link => link.getAttribute('href') === 'tel:+913323456789')).toBe(true);
  expect(screen.getAllByRole('link', { name: '(033) 2345-6789' }).every(link => link.getAttribute('href') === 'tel:03323456789')).toBe(true);
});


test('transport management initially shows a list and Add button, with no inline create form', async () => {
  await loadedScreen();
  expect(screen.queryByLabelText('Transport name')).not.toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('table')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Add transport' }));
  const dialog = screen.getByRole('dialog', { name: 'Add transport' });
  expect(within(dialog).getByLabelText('Transport name')).toHaveValue('');
  expect(within(dialog).getByRole('switch', { name: 'Transport status' })).toHaveAttribute('aria-checked', 'true');
});

test('cancelling or closing Transport creation discards its draft and returns focus to Add', async () => {
  await loadedScreen();
  const add = screen.getByRole('button', { name: 'Add transport' });
  await userEvent.click(add);
  await userEvent.type(screen.getByLabelText('Transport name'), 'Unsaved Roadways');
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(add).toHaveFocus();
  await userEvent.click(add);
  expect(screen.getByLabelText('Transport name')).toHaveValue('');
  await userEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(add).toHaveFocus();
  expect(createTransport).not.toHaveBeenCalled();
});

test('Transport create errors keep the dialog open and preserve its values', async () => {
  vi.mocked(createTransport).mockRejectedValue(new Error('A transport with this name already exists.'));
  await loadedScreen();
  await userEvent.click(screen.getByRole('button', { name: 'Add transport' }));
  const dialog = screen.getByRole('dialog');
  await userEvent.type(within(dialog).getByLabelText('Transport name'), 'Shree Roadways');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Add transport' }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('A transport with this name already exists.');
  expect(within(dialog).getByLabelText('Transport name')).toHaveValue('Shree Roadways');
});

test('Transport create cannot close while saving and closes after the request succeeds', async () => {
  const request = deferred<TransportListItem>();
  vi.mocked(createTransport).mockReturnValue(request.promise);
  await loadedScreen();
  await userEvent.click(screen.getByRole('button', { name: 'Add transport' }));
  const dialog = screen.getByRole('dialog');
  await userEvent.type(within(dialog).getByLabelText('Transport name'), 'New Roadways');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Add transport' }));
  expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled();
  expect(within(dialog).getByRole('button', { name: 'Close dialog' })).toBeDisabled();
  fireEvent(dialog, new Event('cancel', { cancelable: true }));
  expect(dialog).toBeInTheDocument();
  await act(async () => { request.resolve({ ...roadways, id: 't3', name: 'New Roadways' }); });
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});
