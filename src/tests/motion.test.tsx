import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import WelcomePage from '../screens/WelcomePage';
import CopyButton from '../components/CopyButton';

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('pauses when offscreen or hidden, honours reduced motion, and releases observers', () => {
  let onIntersection: (entries: { isIntersecting: boolean }[]) => void = () => {};
  let onPreference: () => void = () => {};
  const disconnect = vi.fn();
  const removePreference = vi.fn();
  const preference = {
    matches: false,
    addEventListener: vi.fn((_event, callback) => { onPreference = callback; }),
    removeEventListener: removePreference,
  };
  vi.stubGlobal('matchMedia', () => preference);
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: typeof onIntersection) { onIntersection = callback; }
    observe = vi.fn();
    disconnect = disconnect;
  });
  const view = render(<MemoryRouter><WelcomePage /></MemoryRouter>);
  const hero = view.container.querySelector('.welcome-hero')!;
  expect(hero.getAttribute('data-motion')).toBe('running');
  fireEvent.click(screen.getByRole('button', { name: 'Pause animation' }));
  expect(hero.getAttribute('data-motion')).toBe('paused');
  fireEvent.click(screen.getByRole('button', { name: 'Resume animation' }));
  act(() => onIntersection([{ isIntersecting: false }]));
  expect(hero.getAttribute('data-motion')).toBe('paused');
  act(() => onIntersection([{ isIntersecting: true }]));
  expect(hero.getAttribute('data-motion')).toBe('running');
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  fireEvent(document, new Event('visibilitychange'));
  expect(hero.getAttribute('data-motion')).toBe('paused');
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  fireEvent(document, new Event('visibilitychange'));
  expect(hero.getAttribute('data-motion')).toBe('running');
  act(() => { preference.matches = true; onPreference(); });
  expect(hero.getAttribute('data-motion')).toBe('paused');
  expect((screen.getByRole('button', { name: 'Reduced motion on' }) as HTMLButtonElement).disabled).toBe(true);
  view.unmount();
  expect(disconnect).toHaveBeenCalled();
  expect(removePreference).toHaveBeenCalledWith('change', expect.any(Function));
});

it('shows Copied only after the clipboard write succeeds', async () => {
  let finish: () => void = () => {};
  const writeText = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  render(<CopyButton text="https://example.com/register/test" />);
  fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
  expect(screen.queryByRole('button', { name: 'Copied!' })).toBeNull();
  await act(async () => finish());
  expect(screen.getByRole('button', { name: 'Copied!' })).toBeTruthy();
  expect(writeText).toHaveBeenCalledWith('https://example.com/register/test');
});

it('reports clipboard failure without claiming the link was copied', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Denied')) } });
  render(<CopyButton text="https://example.com/register/test" />);
  fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Could not copy'));
  expect(screen.queryByRole('button', { name: 'Copied!' })).toBeNull();
});
