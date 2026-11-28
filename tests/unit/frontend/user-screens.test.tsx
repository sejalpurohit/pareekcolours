import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { UserForm } from '@frontend/components/admin/UserForm';
import { UserList } from '@frontend/components/admin/UserList';
import UsersScreen from '@frontend/screens/admin/UsersScreen';
import { createUser, listUsers, deleteUser, updateUser } from '@frontend/api-client/users';
import { api } from '@frontend/api-client/client';
import type { UserListItem } from '@shared/api-types';

vi.mock('@frontend/api-client/users', () => ({ createUser: vi.fn(), updateUser: vi.fn(), listUsers: vi.fn(), deleteUser: vi.fn(), resetUserPassword: vi.fn() }));
vi.mock('@frontend/api-client/client', () => ({ api: vi.fn() }));
const person: UserListItem = { id: 'u1', fullName: 'Anita Shah', email: 'anita@example.com', role: 'salesman', details: null, companyName: null, gstNumber: null, employeeCode: null, mobileNumber: null, address: null, joiningDate: null, isActive: true, assignedDealerIds: [], orderCount: 24, createdAt: '2026-11-01T00:00:00Z' };
const firstDealer: UserListItem = { ...person, id: '11111111-1111-4111-8111-111111111111', fullName: 'Ramesh Patel', email: 'ramesh@example.com', role: 'dealer', companyName: 'Patel Paints' };
const secondDealer: UserListItem = { ...firstDealer, id: '22222222-2222-4222-8222-222222222222', fullName: 'Ramesh Patel', email: 'ramesh.two@example.com', companyName: 'Other Paints', isActive: false };
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
beforeEach(() => {
  vi.mocked(listUsers).mockResolvedValue([]);
  vi.mocked(api).mockResolvedValue({ pincode: '700001', state: 'West Bengal', district: 'Kolkata', localities: [] });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

async function fillRequired() {
  await userEvent.type(screen.getByLabelText('Name'), 'Anita Shah');
  await userEvent.type(screen.getByLabelText('Email address'), 'ANITA@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'password1');
}

function inOrder(elements: HTMLElement[]) {
  elements.slice(1).forEach((element, index) => expect(elements[index].compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy());
}

test('new users require name, email and an eight-character password', async () => {
  render(<UserForm role="dealer" onSaved={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: 'Add dealer' }));
  expect(createUser).not.toHaveBeenCalled();
  expect(screen.getByText('Name is required')).toBeInTheDocument();
  expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
  expect(screen.getByText('Use at least 8 characters')).toBeInTheDocument();
});

test('dealer fields follow the requested order and reuse the India address form', () => {
  render(<UserForm role="dealer" onSaved={() => {}} />);
  inOrder([
    screen.getByLabelText('Name'), screen.getByLabelText(/Company name/), screen.getByLabelText(/GST number/),
    screen.getByLabelText('Email address'), screen.getByLabelText(/Mobile number/), screen.getByLabelText('Address line 1'),
    screen.getByLabelText('Password'), screen.getByRole('switch', { name: 'Account status' }),
  ]);
  expect(screen.getByRole('group', { name: 'Address (optional)' })).toBeInTheDocument();
  expect(screen.getByLabelText('State / Union Territory')).toBeInTheDocument();
  expect(screen.queryByLabelText(/Employee code/)).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Select assigned dealers' })).not.toBeInTheDocument();
  expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
});

test('salesperson fields follow the requested order with assignments after joining date', async () => {
  render(<UserForm role="salesman" onSaved={() => {}} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Add salesman' })).toBeEnabled());
  inOrder([
    screen.getByLabelText('Name'), screen.getByLabelText(/Employee code/), screen.getByLabelText('Email address'),
    screen.getByLabelText(/Mobile number/), screen.getByLabelText('Address line 1'), screen.getByLabelText(/Joining date/),
    screen.getByRole('button', { name: 'Select assigned dealers' }), screen.getByLabelText('Password'), screen.getByRole('switch'),
  ]);
  expect(screen.queryByLabelText(/GST number/)).not.toBeInTheDocument();
});

test('new profile fields are optional, emails are normalised, and accounts default active', async () => {
  vi.mocked(createUser).mockResolvedValue({ ...person, role: 'dealer' });
  const saved = vi.fn();
  render(<UserForm role="dealer" onSaved={saved} />);
  await fillRequired();
  await userEvent.click(screen.getByRole('button', { name: 'Add dealer' }));
  expect(createUser).toHaveBeenCalledWith({ fullName: 'Anita Shah', email: 'anita@example.com', password: 'password1', companyName: null, gstNumber: null, mobileNumber: null, address: null, role: 'dealer', isActive: true });
  expect(saved).toHaveBeenCalledOnce();
});

test('an admin can create an inactive dealer with company, GST, mobile and full address', async () => {
  vi.mocked(createUser).mockResolvedValue({ ...firstDealer, isActive: false });
  render(<UserForm role="dealer" onSaved={() => {}} />);
  await fillRequired();
  await userEvent.type(screen.getByLabelText(/Company name/), 'Patel Paints');
  await userEvent.type(screen.getByLabelText(/GST number/), '19abcde1234f1z5');
  await userEvent.type(screen.getByLabelText(/Mobile number/), '9876543210');
  await userEvent.type(screen.getByLabelText('Address line 1'), '10 Market Road');
  fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '700001' } });
  await waitFor(() => expect(screen.getByLabelText('State / Union Territory')).toHaveValue('West Bengal'));
  await userEvent.type(screen.getByLabelText('City / town'), 'Kolkata');
  await userEvent.click(screen.getByRole('switch'));
  await userEvent.click(screen.getByRole('button', { name: 'Add dealer' }));
  expect(createUser).toHaveBeenCalledWith(expect.objectContaining({ companyName: 'Patel Paints', gstNumber: '19ABCDE1234F1Z5', mobileNumber: '9876543210', isActive: false, address: { line1: '10 Market Road', line2: '', pincode: '700001', city: 'Kolkata', state: 'West Bengal', country: 'IN' } }));
  expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
});

test('partially filled profile addresses show the shared field errors', async () => {
  render(<UserForm role="dealer" onSaved={() => {}} />);
  await fillRequired();
  await userEvent.type(screen.getByLabelText('Address line 1'), '10 Market Road');
  await userEvent.click(screen.getByRole('button', { name: 'Add dealer' }));
  expect(createUser).not.toHaveBeenCalled();
  expect(screen.getByLabelText('PIN code')).toHaveAccessibleDescription('Enter a valid 6-digit Indian PIN code');
  expect(screen.getByLabelText('City / town')).toHaveAccessibleDescription('Enter a city or town');
});

test('dealer assignment supports multiple IDs even for duplicate names, includes inactive dealers and searches company/email', async () => {
  vi.mocked(listUsers).mockResolvedValue([firstDealer, secondDealer, { ...firstDealer, id: '33333333-3333-4333-8333-333333333333', fullName: 'Deleted Dealer', deletedAt: '2026-11-01' }]);
  vi.mocked(createUser).mockResolvedValue(person);
  render(<UserForm role="salesman" onSaved={() => {}} />);
  await fillRequired();
  await userEvent.click(screen.getByRole('button', { name: 'Select assigned dealers' }));
  expect(listUsers).toHaveBeenCalledWith('dealer');
  expect(screen.queryByRole('checkbox', { name: /Deleted Dealer/ })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('checkbox', { name: /Ramesh Patel Patel Paints/ }));
  await userEvent.type(screen.getByRole('searchbox', { name: 'Search assigned dealers' }), 'ramesh.two');
  expect(screen.getAllByRole('checkbox')).toHaveLength(1);
  await userEvent.click(screen.getByRole('checkbox', { name: /Ramesh Patel \(Inactive\)/ }));
  await userEvent.click(screen.getByRole('button', { name: 'Done' }));
  await userEvent.type(screen.getByLabelText(/Employee code/), 'EMP-004');
  fireEvent.change(screen.getByLabelText(/Joining date/), { target: { value: '2026-11-01' } });
  await userEvent.click(screen.getByRole('button', { name: 'Add salesman' }));
  expect(createUser).toHaveBeenCalledWith(expect.objectContaining({ role: 'salesman', employeeCode: 'EMP-004', joiningDate: '2026-11-01', assignedDealerIds: [firstDealer.id, secondDealer.id] }));
});

test('editing preselects assigned dealers and allows clearing them without changing the password or legacy details', async () => {
  vi.mocked(listUsers).mockResolvedValue([firstDealer, secondDealer]);
  vi.mocked(updateUser).mockResolvedValue(person);
  render(<UserForm role="salesman" user={{ ...person, details: 'Keep legacy data', assignedDealerIds: [firstDealer.id, secondDealer.id] }} onSaved={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: 'Select assigned dealers' }));
  expect(screen.getAllByRole('checkbox').every(checkbox => (checkbox as HTMLInputElement).checked)).toBe(true);
  await userEvent.click(screen.getByRole('button', { name: 'Clear assigned dealers' }));
  await userEvent.click(screen.getByRole('button', { name: 'Done' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(updateUser).toHaveBeenCalledWith(person.id, expect.objectContaining({ assignedDealerIds: [] }));
  const patch = vi.mocked(updateUser).mock.calls[0][1];
  expect(patch).not.toHaveProperty('password');
  expect(patch).not.toHaveProperty('details');
});

test('editing allows an optional new password and clearing saved profile values', async () => {
  vi.mocked(updateUser).mockResolvedValue(firstDealer);
  render(<UserForm role="dealer" user={{ ...firstDealer, address: { line1: '10 Road', line2: '', pincode: '700001', city: 'Kolkata', state: 'West Bengal', country: 'IN' } }} onSaved={() => {}} />);
  await userEvent.clear(screen.getByLabelText(/Company name/));
  await userEvent.clear(screen.getByLabelText('Address line 1'));
  await userEvent.clear(screen.getByLabelText('PIN code'));
  await userEvent.clear(screen.getByLabelText('City / town'));
  await userEvent.selectOptions(screen.getByLabelText('State / Union Territory'), '');
  await userEvent.type(screen.getByLabelText(/Password/), 'newpassword1');
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(updateUser).toHaveBeenCalledWith(firstDealer.id, expect.objectContaining({ companyName: null, address: null, password: 'newpassword1' }));
});

test('unavailable saved dealer assignments remain visible until explicitly removed', async () => {
  vi.mocked(listUsers).mockResolvedValue([]);
  render(<UserForm role="salesman" user={{ ...person, assignedDealerIds: [firstDealer.id] }} onSaved={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: 'Select assigned dealers' }));
  expect(screen.getByRole('checkbox', { name: /Unavailable dealer/ })).toBeChecked();
  await userEvent.click(screen.getByRole('checkbox', { name: /Unavailable dealer/ }));
  expect(screen.queryByRole('checkbox', { name: /Unavailable dealer/ })).not.toBeInTheDocument();
});

test('failed dealer loading can retry and preserves assignments', async () => {
  vi.mocked(listUsers).mockRejectedValueOnce(new Error('Dealers could not be loaded.')).mockResolvedValue([firstDealer]);
  render(<UserForm role="salesman" user={{ ...person, assignedDealerIds: [firstDealer.id] }} onSaved={() => {}} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Retry loading dealers' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Select assigned dealers' })).toHaveTextContent('Ramesh Patel'));
});

test('assignment dropdown Escape closes it without submitting the form', async () => {
  vi.mocked(listUsers).mockResolvedValue([firstDealer]);
  render(<UserForm role="salesman" onSaved={() => {}} />);
  const trigger = screen.getByRole('button', { name: 'Select assigned dealers' });
  await userEvent.click(trigger);
  await userEvent.keyboard('{Escape}');
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
  expect(trigger).toHaveFocus();
  expect(createUser).not.toHaveBeenCalled();
});

test('a password-only failure keeps the form open and refreshes the saved profile', async () => {
  const failure = Object.assign(new Error('Profile saved, but the password could not be updated.'), { code: 'password_update_failed' });
  vi.mocked(updateUser).mockRejectedValue(failure);
  const saved = vi.fn(); const profileSaved = vi.fn();
  render(<UserForm role="dealer" user={firstDealer} onSaved={saved} onProfileSaved={profileSaved} />);
  await userEvent.type(screen.getByLabelText(/Password/), 'newpassword1');
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Profile saved, but the password could not be updated.');
  expect(profileSaved).toHaveBeenCalledOnce(); expect(saved).not.toHaveBeenCalled();
});

test('order counts link to the person-filtered list', async () => {
  vi.mocked(listUsers).mockResolvedValue([person]);
  render(<UserList role="salesman" />);
  expect(await screen.findByRole('link', { name: '24' })).toHaveAttribute('href', '/admin/orders?placedBy=u1');
});

test('salesmen default to active accounts and can show inactive or all accounts', async () => {
  vi.mocked(listUsers).mockResolvedValue([person, { ...person, id: 'u2', fullName: 'Inactive Salesman', isActive: false }]);
  render(<UserList role="salesman" />);
  const filter = screen.getByRole('combobox', { name: 'Account status filter' });
  expect(filter).toHaveValue('active');
  await screen.findByRole('link', { name: '24' });
  expect(screen.queryByRole('switch', { name: 'Account status for Inactive Salesman' })).not.toBeInTheDocument();
  await userEvent.selectOptions(filter, 'inactive');
  expect(screen.getAllByRole('switch', { name: 'Account status for Inactive Salesman' })).toHaveLength(2);
  expect(screen.queryByRole('switch', { name: 'Account status for Anita Shah' })).not.toBeInTheDocument();
  await userEvent.selectOptions(filter, 'all');
  expect(screen.getAllByRole('switch')).toHaveLength(4);
});

test('list switches deactivate and reactivate accounts with only a status patch', async () => {
  vi.mocked(listUsers).mockResolvedValue([firstDealer]);
  vi.mocked(updateUser).mockResolvedValueOnce({ ...firstDealer, isActive: false }).mockResolvedValueOnce(firstDealer);
  render(<UserList role="dealer" />);
  await userEvent.click((await screen.findAllByRole('switch'))[0]);
  expect(updateUser).toHaveBeenNthCalledWith(1, firstDealer.id, { isActive: false });
  expect(await screen.findByRole('status')).toHaveTextContent('Ramesh Patel is now inactive.');
  expect(screen.getAllByRole('switch')[0]).toHaveAttribute('aria-checked', 'false');
  await userEvent.click(screen.getAllByRole('switch')[0]);
  expect(updateUser).toHaveBeenNthCalledWith(2, firstDealer.id, { isActive: true });
  await waitFor(() => expect(screen.getAllByRole('switch')[0]).toHaveAttribute('aria-checked', 'true'));
});

test('failed status updates keep the existing state and show the error', async () => {
  vi.mocked(listUsers).mockResolvedValue([firstDealer]);
  vi.mocked(updateUser).mockRejectedValue(new Error('Please try again.'));
  render(<UserList role="dealer" />);
  await userEvent.click((await screen.findAllByRole('switch'))[0]);
  expect(await screen.findByRole('alert')).toHaveTextContent('Please try again.');
  expect(screen.getAllByRole('switch')[0]).toHaveAttribute('aria-checked', 'true');
});

test('a person is deleted only after confirmation', async () => {
  vi.mocked(listUsers).mockResolvedValue([person]);
  vi.mocked(deleteUser).mockResolvedValue(undefined);
  render(<UserList role="salesman" />);
  const buttons = await screen.findAllByRole('button', { name: 'Delete Anita Shah' });
  await userEvent.click(buttons[0]);
  expect(deleteUser).not.toHaveBeenCalled();
  expect(screen.getByText('They will not be able to log in. Their orders stay.')).toBeInTheDocument();
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
  expect(deleteUser).toHaveBeenCalledExactlyOnceWith('u1');
});


test('a late list refresh cannot undo a confirmed account status change', async () => {
  let resolveOldRefresh!: (users: UserListItem[]) => void;
  let resolveFreshRefresh!: (users: UserListItem[]) => void;
  const oldRefresh = new Promise<UserListItem[]>(resolve => { resolveOldRefresh = resolve; });
  const freshRefresh = new Promise<UserListItem[]>(resolve => { resolveFreshRefresh = resolve; });
  vi.mocked(listUsers).mockResolvedValueOnce([firstDealer]).mockReturnValueOnce(oldRefresh).mockReturnValueOnce(freshRefresh);
  vi.mocked(updateUser).mockResolvedValue({ ...firstDealer, isActive: false });
  const { rerender } = render(<UserList role="dealer" refreshKey={0} />);
  await screen.findAllByRole('switch');
  rerender(<UserList role="dealer" refreshKey={1} />);
  await waitFor(() => expect(listUsers).toHaveBeenCalledTimes(2));
  await userEvent.click(screen.getAllByRole('switch')[0]);
  await waitFor(() => expect(screen.getAllByRole('switch')[0]).toHaveAttribute('aria-checked', 'false'));
  await act(async () => { resolveOldRefresh([firstDealer]); });
  await waitFor(() => expect(listUsers).toHaveBeenCalledTimes(3));
  expect(screen.getAllByRole('switch')[0]).toHaveAttribute('aria-checked', 'false');
  await act(async () => { resolveFreshRefresh([{ ...firstDealer, isActive: false }]); });
  expect(screen.getAllByRole('switch')[0]).toHaveAttribute('aria-checked', 'false');
});

test('a refresh started during a status update cannot replace its newer result', async () => {
  let resolveStatus!: (user: UserListItem) => void;
  let resolveOldRefresh!: (users: UserListItem[]) => void;
  const statusUpdate = new Promise<UserListItem>(resolve => { resolveStatus = resolve; });
  const oldRefresh = new Promise<UserListItem[]>(resolve => { resolveOldRefresh = resolve; });
  vi.mocked(listUsers).mockResolvedValueOnce([firstDealer]).mockReturnValueOnce(oldRefresh).mockResolvedValue([{ ...firstDealer, isActive: false }]);
  vi.mocked(updateUser).mockReturnValue(statusUpdate);
  const { rerender } = render(<UserList role="dealer" refreshKey={0} />);
  await userEvent.click((await screen.findAllByRole('switch'))[0]);
  rerender(<UserList role="dealer" refreshKey={1} />);
  await waitFor(() => expect(listUsers).toHaveBeenCalledTimes(2));
  await act(async () => { resolveStatus({ ...firstDealer, isActive: false }); });
  expect(screen.getAllByRole('switch')[0]).toHaveAttribute('aria-checked', 'false');
  await act(async () => { resolveOldRefresh([firstDealer]); });
  await waitFor(() => expect(listUsers).toHaveBeenCalledTimes(3));
  expect(screen.getAllByRole('switch')[0]).toHaveAttribute('aria-checked', 'false');
});


test.each(['dealer', 'salesman'] as const)('%s management initially shows only an Add button and list, then opens the create dialog', async role => {
  render(<UsersScreen role={role} />);
  expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: `Add ${role}` }));
  const dialog = screen.getByRole('dialog', { name: `Add ${role}` });
  expect(within(dialog).getByLabelText('Name')).toHaveValue('');
  expect(within(dialog).getByRole('switch', { name: 'Account status' })).toHaveAttribute('aria-checked', 'true');
});

test.each(['dealer', 'salesman'] as const)('%s create dialog closes on save, refreshes the list and returns focus to Add', async role => {
  vi.mocked(createUser).mockResolvedValue({ ...person, role });
  render(<UsersScreen role={role} />);
  const add = screen.getByRole('button', { name: `Add ${role}` });
  await userEvent.click(add);
  await fillRequired();
  const dialog = screen.getByRole('dialog');
  await waitFor(() => expect(within(dialog).getByRole('button', { name: `Add ${role}` })).toBeEnabled());
  await userEvent.click(within(dialog).getByRole('button', { name: `Add ${role}` }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
  expect(add).toHaveFocus();
  expect(listUsers).toHaveBeenLastCalledWith(role);
  expect(screen.getByRole('status')).toHaveTextContent('added. Share their login details');
});

test('cancelling a dealer create dialog clears the draft and returns focus to Add', async () => {
  render(<UsersScreen role="dealer" />);
  const add = screen.getByRole('button', { name: 'Add dealer' });
  await userEvent.click(add);
  await userEvent.type(screen.getByLabelText('Name'), 'Unsaved dealer');
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(add).toHaveFocus();
  await userEvent.click(add);
  expect(screen.getByLabelText('Name')).toHaveValue('');
  await userEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(add).toHaveFocus();
  expect(createUser).not.toHaveBeenCalled();
});

test('create errors stay inside the account dialog and preserve the draft', async () => {
  vi.mocked(createUser).mockRejectedValue(new Error('This email address is already in use.'));
  render(<UsersScreen role="dealer" />);
  await userEvent.click(screen.getByRole('button', { name: 'Add dealer' }));
  await fillRequired();
  const dialog = screen.getByRole('dialog');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Add dealer' }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('This email address is already in use.');
  expect(within(dialog).getByLabelText('Name')).toHaveValue('Anita Shah');
  expect(within(dialog).getByLabelText('Email address')).toHaveValue('ANITA@example.com');
});

test('a saving account create dialog blocks Cancel, close and Escape until the request completes', async () => {
  let finish!: (user: UserListItem) => void;
  vi.mocked(createUser).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  render(<UsersScreen role="dealer" />);
  await userEvent.click(screen.getByRole('button', { name: 'Add dealer' }));
  await fillRequired();
  const dialog = screen.getByRole('dialog');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Add dealer' }));
  expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled();
  expect(within(dialog).getByRole('button', { name: 'Close dialog' })).toBeDisabled();
  fireEvent(dialog, new Event('cancel', { cancelable: true }));
  expect(dialog).toBeInTheDocument();
  await act(async () => { finish({ ...person, role: 'dealer' }); });
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});
