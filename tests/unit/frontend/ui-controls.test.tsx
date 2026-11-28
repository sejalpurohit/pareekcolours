import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { Button, PipelineBar, QuantityStepper, SearchSelect } from '@frontend/components/ui';
import type { OrderStatus } from '@shared/types';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

test('a loading or disabled button cannot trigger its action', async () => {
  const onClick = vi.fn();
  const { rerender } = render(<Button loading onClick={onClick}>Save</Button>);
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(onClick).not.toHaveBeenCalled();
  rerender(<Button disabled onClick={onClick}>Save</Button>);
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(onClick).not.toHaveBeenCalled();
  rerender(<Button onClick={onClick}>Save</Button>);
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(onClick).toHaveBeenCalledOnce();
});

function Packs({ initial = 1 }: { initial?: number }) {
  const [value, setValue] = useState(initial);
  return <QuantityStepper value={value} onChange={setValue} />;
}

test('pack controls respect the quantity limits and allow typing a replacement', async () => {
  render(<Packs />);
  const quantity = screen.getByRole('spinbutton', { name: 'Number of packs' });
  expect(screen.getByRole('button', { name: 'Fewer packs' })).toBeDisabled();
  await userEvent.click(screen.getByRole('button', { name: 'More packs' }));
  expect(quantity).toHaveValue(2);
  await userEvent.click(screen.getByRole('button', { name: 'Fewer packs' }));
  expect(quantity).toHaveValue(1);
  fireEvent.change(quantity, { target: { value: '100000' } });
  expect(screen.getByRole('button', { name: 'More packs' })).toBeDisabled();
  await userEvent.clear(quantity);
  expect(quantity).toHaveValue(null);
  await userEvent.type(quantity, '12');
  expect(quantity).toHaveValue(12);
});

test('increasing an empty quantity starts from one without submitting its enclosing form', async () => {
  const submit = vi.fn(event => event.preventDefault());
  render(<form onSubmit={submit}><Packs initial={NaN} /></form>);
  await userEvent.click(screen.getByRole('button', { name: 'More packs' }));
  expect(screen.getByRole('spinbutton', { name: 'Number of packs' })).toHaveValue(1);
  expect(submit).not.toHaveBeenCalled();
});

test('the status overview reports the chosen filter and can return to all orders', async () => {
  const counts: Record<OrderStatus, number> = { created: 2, confirmed: 3, in_production: 0, in_transit: 1, delivered: 0, completed: 4, cancelled: 0 };
  const onSelect = vi.fn();
  render(<PipelineBar counts={counts} active="created" onSelect={onSelect} />);
  await userEvent.click(screen.getByRole('button', { name: 'Confirmed 3' }));
  expect(onSelect).toHaveBeenLastCalledWith('confirmed');
  await userEvent.click(screen.getByRole('button', { name: 'All 10' }));
  expect(onSelect).toHaveBeenLastCalledWith('');
});

test('selecting a searchable shade with Enter does not submit the surrounding form', async () => {
  const submit = vi.fn(event => event.preventDefault());
  const onChange = vi.fn();
  function Shade() {
    const [value, setValue] = useState('');
    return <form onSubmit={submit}>
      <SearchSelect label="Shade" value={value} onChange={next => { setValue(next); onChange(next); }} options={[{ name: 'Ivory White' }, { name: 'Aquamarine' }]} />
      <button type="submit">Add</button>
    </form>;
  }
  render(<Shade />);
  const shade = screen.getByRole('combobox', { name: 'Shade' });
  await userEvent.type(shade, 'Ivory');
  await userEvent.keyboard('{ArrowDown}{Enter}');
  expect(shade).toHaveValue('Ivory White');
  expect(onChange).toHaveBeenLastCalledWith('Ivory White');
  expect(submit).not.toHaveBeenCalled();
});
