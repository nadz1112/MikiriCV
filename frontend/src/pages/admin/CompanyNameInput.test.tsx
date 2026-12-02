// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CompanyNameInput } from './CompanyNameInput';
vi.mock('../../services/api', () => ({ api: { get: async () => ({ data: { data: [{ id: 'a', name: 'Alpha Group' }] } }) } }));
afterEach(cleanup);
it('A1 suggests existing companies only when typing and accepts keyboard selection or free text', async () => {
  function Form() { const [value, setValue] = useState(''); return <><label htmlFor="company">Công ty</label><CompanyNameInput id="company" value={value} onChange={setValue} /></>; }
  render(<Form />);
  const input = screen.getByRole('combobox', { name: 'Công ty' }) as HTMLInputElement;
  expect(input.hasAttribute('list')).toBe(false);
  fireEvent.focus(input);
  expect(screen.queryByRole('listbox')).toBeNull();
  fireEvent.change(input, { target: { value: 'Al' } });
  await screen.findByRole('option', { name: 'Alpha Group' });
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(input.value).toBe('Alpha Group');
  expect(screen.queryByRole('listbox')).toBeNull();
  fireEvent.change(input, { target: { value: 'Công ty mới' } });
  expect(input.value).toBe('Công ty mới');
});
