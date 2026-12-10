import React from 'react';
import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SponsorService from 'services/SponsorService';
import { MallOrderService } from 'services/MallOrderService';
import VirtualMall, { MallOrderEditor } from './VirtualMall';
import { categoryId } from 'utils/categories';
import theme from 'theme/theme';

jest.mock('services/SponsorService', () => ({ __esModule: true, default: { getAll: jest.fn() } }));
jest.mock('hooks/useCategories', () => ({ __esModule: true, default: () => ({ categories: ['Restaurantes/Sodas'] }) }));
jest.mock('apiConfig', () => ({ db: {} }));
jest.mock('services/MallOrderService', () => ({
  ...jest.requireActual('services/MallOrderService'),
  MallOrderService: { get: jest.fn(), save: jest.fn() },
}));
jest.mock('./PublicPage', () => ({ PublicPage: ({ children, onBack, backLabel }: { children: React.ReactNode; onBack?: () => void; backLabel?: string }) =>
  <>{onBack && <button onClick={onBack}>{backLabel}</button>}{children}</> }));

beforeEach(() => {
  (MallOrderService.get as jest.Mock).mockResolvedValue({});
  (MallOrderService.save as jest.Mock).mockResolvedValue(undefined);
});

const renderMall = () => render(<ChakraProvider theme={theme}><MemoryRouter><VirtualMall /></MemoryRouter></ChakraProvider>);

describe('VirtualMall flight navigation', () => {
  it('shows contacts on arrival, expands the description and restores focus and exploration when closed', async () => {
    const description = 'Información real del negocio. '.repeat(12);
    (SponsorService.getAll as jest.Mock).mockResolvedValue([{
      id: 'station', name: 'Negocio de prueba', category: 'Restaurantes/Sodas', active: true,
      logoUrl: '', links: ['https://wa.me/50688888888', 'https://www.instagram.com/test'],
      description, directions: 'Frente al parque', videoUrl: 'https://example.com/video.mp4',
    }]);
    renderMall();
    fireEvent.click(await screen.findByRole('button', { name: /Entrar a Alimentos \/ Bebidas/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar a Restaurantes/Sodas, 1 negocios' }));
    const station = screen.getByRole('button', { name: 'Abrir ficha de Negocio de prueba' });
    station.focus();
    fireEvent.click(station);
    const dialog = await screen.findByRole('dialog');
    const panel = within(dialog);
    expect(panel.getByRole('link', { name: /WhatsApp/ }).getAttribute('href')).toBe('https://wa.me/50688888888');
    expect(panel.getByRole('link', { name: /Instagram/ })).toBeTruthy();
    expect(panel.getByText('Cómo llegar')).toBeTruthy();
    expect(panel.getByText(/Frente al parque/)).toBeTruthy();
    expect(panel.queryByRole('button', { name: /Abrir contactos|Mostrar redes/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ruta: siguiente' })).toBeNull();
    fireEvent.click(panel.getByRole('button', { name: 'Ver más' }));
    expect(panel.getByText(description.trim())).toBeTruthy();
    const videoButton = panel.getByRole('button', { name: 'Ver video del negocio' });
    videoButton.focus();
    fireEvent.click(videoButton);
    await waitFor(() => expect(screen.getAllByRole('dialog', { hidden: true })).toHaveLength(2));
    const videoDialog = screen.getByRole('dialog');
    expect(within(videoDialog).getByLabelText('Video de Negocio de prueba').getAttribute('src')).toBe('https://example.com/video.mp4');
    fireEvent.click(within(videoDialog).getByRole('button', { name: 'Cerrar' }));
    await waitFor(() => expect(screen.getAllByRole('dialog', { hidden: true })).toHaveLength(1));
    await waitFor(() => expect(videoButton.matches(':focus')).toBe(true));
    fireEvent.click(panel.getByRole('button', { name: 'Seguir explorando' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(station.matches(':focus')).toBe(true));
    expect(screen.getByLabelText('Astronauta en Negocio de prueba')).toBeTruthy();
    expect(screen.getByText('1 / 1 EXPLORADAS')).toBeTruthy();
    fireEvent.click(station);
    await screen.findByRole('dialog');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape', keyCode: 27 });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 3000 });
    expect(screen.getByRole('button', { name: 'Volver a categorías específicas' })).toBeTruthy();
  }, 15000);

  it('opens a linked business without inventing unavailable contacts, location or video', async () => {
    (SponsorService.getAll as jest.Mock).mockResolvedValue([{
      id: 'linked', name: 'Negocio sin contactos', category: 'Restaurantes/Sodas', active: true, logoUrl: '', links: [],
    }]);
    render(<ChakraProvider theme={theme}><MemoryRouter initialEntries={['/mall?business=linked']}><VirtualMall /></MemoryRouter></ChakraProvider>);
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('heading', { name: 'Negocio sin contactos' })).toBeTruthy();
    expect(dialog.queryByText('CONTACTO DEL NEGOCIO')).toBeNull();
    expect(dialog.queryByText('Cómo llegar')).toBeNull();
    expect(dialog.queryByRole('button', { name: 'Ver video del negocio' })).toBeNull();
    fireEvent.click(dialog.getByRole('button', { name: 'Cerrar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Abrir ficha de Negocio sin contactos' })).toBeTruthy();
  });

  it.each([1, 3, 8])('paginates %i businesses in groups of at most eight and returns to the main map', async (count) => {
    (SponsorService.getAll as jest.Mock).mockResolvedValue(Array.from({ length: count }, (_, i) => ({
      id: String(i), name: `Negocio ${i + 1}`, category: 'Restaurantes/Sodas', active: true, order: i, logoUrl: '', links: [],
    })));
    renderMall();
    fireEvent.click(await screen.findByRole('button', { name: /Entrar a Alimentos \/ Bebidas/ }));
    fireEvent.click(await screen.findByRole('button', { name: `Entrar a Restaurantes/Sodas, ${count} negocios` }));
    expect(screen.getAllByRole('button', { name: /Abrir ficha de/ })).toHaveLength(Math.min(count, 8));
    const next = screen.getByRole('button', { name: 'Ruta: siguiente' });
    expect((next as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Volver a categorías específicas' }));
    expect(screen.getByRole('button', { name: `Entrar a Restaurantes/Sodas, ${count} negocios` })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Abrir ficha de/ })).toBeNull();
  });
  it('navigates a ninth business on its own route without dropping any businesses', async () => {
    (SponsorService.getAll as jest.Mock).mockResolvedValue(Array.from({ length: 9 }, (_, i) => ({
      id: String(i), name: `Negocio ${i + 1}`, category: 'Restaurantes/Sodas', active: true, order: i, logoUrl: '', links: [],
    })));
    renderMall();
    fireEvent.click(await screen.findByRole('button', { name: /Entrar a Alimentos \/ Bebidas/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar a Restaurantes/Sodas, 9 negocios' }));
    expect(screen.getAllByRole('button', { name: /Abrir ficha de/ })).toHaveLength(8);
    fireEvent.click(screen.getByRole('button', { name: 'Ruta: siguiente' }));
    expect(screen.getAllByRole('button', { name: /Abrir ficha de/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Abrir ficha de Negocio 9' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ruta: anterior' }));
    expect(screen.getAllByRole('button', { name: /Abrir ficha de/ })).toHaveLength(8);
  });

  it('shows separate geographic sectors and the zone beneath each business logo', async () => {
    (SponsorService.getAll as jest.Mock).mockResolvedValue([
      { id: 'p', name: 'Negocio Palmichal', canton: 'Acosta', district: 'Palmichal', category: 'Restaurantes/Sodas', active: true, logoUrl: '/logo.png', links: [] },
      { id: 'g', name: 'Negocio Guaitil', canton: 'Acosta', district: 'Guaitil', category: 'Restaurantes/Sodas', active: true, logoUrl: '/logo.png', links: [] },
    ]);
    renderMall();
    fireEvent.click(await screen.findByRole('button', { name: /Entrar a Alimentos \/ Bebidas/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar a Restaurantes/Sodas, 2 negocios' }));
    const guaitil = screen.getByRole('button', { name: 'Abrir ficha de Negocio Guaitil' });
    expect(within(guaitil).getByText('Acosta · Guaitil')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Abrir ficha de Negocio Palmichal' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ruta: siguiente' }));
    expect(within(screen.getByRole('button', { name: 'Abrir ficha de Negocio Palmichal' })).getByText('Acosta · Palmichal')).toBeTruthy();
  });

  it('moves the astronaut to the selected station and remembers exploration during the visit', async () => {
    (SponsorService.getAll as jest.Mock).mockResolvedValue([1, 2].map((id) => ({
      id: String(id), name: `Negocio ${id}`, category: 'Restaurantes/Sodas', active: true, order: id, logoUrl: '', links: [],
    })));
    renderMall();
    fireEvent.click(await screen.findByRole('button', { name: /Entrar a Alimentos \/ Bebidas/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar a Restaurantes/Sodas, 2 negocios' }));
    expect(screen.getByLabelText('Astronauta listo para explorar')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir ficha de Negocio 1' }));
    expect(screen.getByLabelText('Astronauta en Negocio 1')).toBeTruthy();
    expect(screen.getByText('1 / 2 EXPLORADAS')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir ficha de Negocio 2' }));
    expect(screen.getByLabelText('Astronauta en Negocio 2')).toBeTruthy();
    expect(screen.getByText('2 / 2 EXPLORADAS')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Volver a categorías específicas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Entrar a Restaurantes/Sodas, 2 negocios' }));
    expect(screen.getByText('2 / 2 EXPLORADAS')).toBeTruthy();
  });

});

it('paginates categories on desktop too instead of overlapping more than eight stations', async () => {
  (SponsorService.getAll as jest.Mock).mockResolvedValue(Array.from({ length: 9 }, (_, index) => ({
    id: String(index), name: `Local ${index}`, category: `Categoría ${index + 1}`, active: true, logoUrl: '', links: [], order: index,
  })));
  renderMall();
  fireEvent.click(await screen.findByRole('button', { name: 'Entrar a Otros, 9 negocios' }));
  expect(screen.getAllByRole('button', { name: /^Entrar a Categoría / })).toHaveLength(8);
  fireEvent.click(screen.getByRole('button', { name: 'Sector: siguiente' }));
  expect(screen.getAllByRole('button', { name: /^Entrar a Categoría / })).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Entrar a Categoría 9, 1 negocios' })).toBeTruthy();
});

it('returns one level at a time when opened from a shared business link', async () => {
  (SponsorService.getAll as jest.Mock).mockResolvedValue([{ id: 'linked-back', name: 'Local compartido', category: 'Restaurantes/Sodas', active: true, logoUrl: '', links: [] }]);
  render(<ChakraProvider theme={theme}><MemoryRouter initialEntries={['/mall?business=linked-back']}><VirtualMall /></MemoryRouter></ChakraProvider>);
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.getByRole('button', { name: 'Compartir negocio' })).toBeTruthy();
  fireEvent.click(dialog.getByRole('button', { name: 'Seguir explorando' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 5000 });
  fireEvent.click(screen.getByRole('button', { name: 'Volver a categorías específicas' }));
  expect(screen.getByRole('button', { name: 'Entrar a Restaurantes/Sodas, 1 negocios' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Volver a categorías generales' }));
  expect(screen.getByRole('button', { name: 'Entrar a Alimentos / Bebidas, 1 negocios' })).toBeTruthy();
});
it('keeps the selected category when switching views and returns using game controls', async () => {
  (SponsorService.getAll as jest.Mock).mockResolvedValue([{ id: 'view', name: 'Local', category: 'Restaurantes/Sodas', active: true, logoUrl: '', links: [] }]);
  renderMall();
  fireEvent.click(await screen.findByRole('button', { name: /Entrar a Alimentos \/ Bebidas/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Entrar a Restaurantes/Sodas, 1 negocios' }));
  fireEvent.click(screen.getByRole('button', { name: 'Usar vista sencilla' }));
  expect((screen.getAllByRole('combobox')[0] as HTMLSelectElement).value).toBe('Restaurantes/Sodas');
  fireEvent.click(screen.getByRole('button', { name: 'Volver a categorías específicas' }));
  expect((screen.getAllByRole('combobox')[0] as HTMLSelectElement).value).toBe('');
  fireEvent.click(screen.getByRole('button', { name: 'Ver mapa interactivo' }));
  expect(screen.getByRole('button', { name: 'Entrar a Restaurantes/Sodas, 1 negocios' })).toBeTruthy();
  expect(screen.queryByRole('navigation', { name: 'Navegación de categorías' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Volver a categorías generales' }));
  expect(screen.getByRole('button', { name: 'Entrar a Alimentos / Bebidas, 1 negocios' })).toBeTruthy();
});

it('includes one business in each specific category without double counting its general group', async () => {
  (SponsorService.getAll as jest.Mock).mockResolvedValue([{
    id: 'multi', name: 'Café y soda', category: 'Restaurantes/Sodas', categories: ['Restaurantes/Sodas', 'Cafeterías'], active: true, order: 1, logoUrl: '', links: [],
  }]);
  renderMall();
  fireEvent.click(await screen.findByRole('button', { name: 'Entrar a Alimentos / Bebidas, 1 negocios' }));
  fireEvent.click(screen.getByRole('button', { name: 'Entrar a Restaurantes/Sodas, 1 negocios' }));
  expect(screen.getAllByRole('button', { name: 'Abrir ficha de Café y soda' })).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Volver a categorías específicas' }));
  fireEvent.click(screen.getByRole('button', { name: 'Entrar a Cafeterías, 1 negocios' }));
  expect(screen.getAllByRole('button', { name: 'Abrir ficha de Café y soda' })).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Usar vista sencilla' }));
  expect(screen.getAllByRole('heading', { name: 'Café y soda' })).toHaveLength(1);
});

it('previews a new station order and only publishes it when saved', async () => {
  (SponsorService.getAll as jest.Mock).mockResolvedValue([
    { id: 'a', name: 'Primero', category: 'Restaurantes/Sodas', active: true, logoUrl: '', links: [] },
    { id: 'b', name: 'Segundo', category: 'Restaurantes/Sodas', active: true, logoUrl: '', links: [] },
  ]);
  render(<ChakraProvider theme={theme}><MemoryRouter><MallOrderEditor /></MemoryRouter></ChakraProvider>);
  fireEvent.click(await screen.findByRole('button', { name: /Entrar a Alimentos \/ Bebidas/ }));
  fireEvent.click(screen.getByRole('button', { name: /Entrar a Restaurantes\/Sodas/ }));
  fireEvent.keyDown(screen.getByRole('button', { name: 'Abrir ficha de Segundo' }), { altKey: true, key: 'ArrowUp' });
  expect(screen.getAllByRole('button', { name: /Abrir ficha de/ })[0].textContent).toBe('Segundo');
  expect(MallOrderService.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
  await waitFor(() => expect(MallOrderService.save).toHaveBeenCalledWith({ ['businesses:' + categoryId('sponsors', 'Restaurantes/Sodas')]: ['b', 'a'] }));
});

it('swaps only the source and destination categories when dropped on the next sector arrow', async () => {
  (SponsorService.getAll as jest.Mock).mockResolvedValue(Array.from({ length: 9 }, (_, index) => ({
    id: String(index), name: `Local ${index}`, category: `Categoría ${index + 1}`, active: true, logoUrl: '', links: [],
  })));
  render(<ChakraProvider theme={theme}><MemoryRouter><MallOrderEditor /></MemoryRouter></ChakraProvider>);
  fireEvent.click(await screen.findByRole('button', { name: 'Entrar a Otros, 9 negocios' }));

  const card = screen.getByRole('button', { name: 'Entrar a Categoría 1, 1 negocios' });
  const next = screen.getByRole('button', { name: 'Sector: siguiente' });
  const hitTest = document.elementFromPoint;
  document.elementFromPoint = () => next;
  try {
    for (const [type, x] of [['pointerdown', 20], ['pointermove', 80], ['pointerup', 80]] as const) {
      const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: 100 });
      Object.defineProperties(event, { isPrimary: { value: true }, pointerId: { value: 1 } });
      fireEvent(card, event);
    }
  } finally {
    document.elementFromPoint = hitTest;
  }

  const firstPage = screen.getAllByRole('button', { name: /^Entrar a Categoría / });
  expect(firstPage[0].getAttribute('aria-label')).toBe('Entrar a Categoría 9, 1 negocios');
  expect(firstPage[1].getAttribute('aria-label')).toBe('Entrar a Categoría 2, 1 negocios');
  fireEvent.click(next);
  expect(screen.getByRole('button', { name: 'Entrar a Categoría 1, 1 negocios' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
  await waitFor(() => expect(MallOrderService.save).toHaveBeenCalledTimes(1));
});

it('shows the same business zones in the editor and prevents swaps across zones', async () => {
  (SponsorService.getAll as jest.Mock).mockResolvedValue([
    { id: 'local1', name: 'Local Palmichal', canton: 'Acosta', district: 'Palmichal', category: 'Restaurantes/Sodas', active: true, logoUrl: '', links: [] },
    { id: 'local2', name: 'Local Guaitil', canton: 'Acosta', district: 'Guaitil', category: 'Restaurantes/Sodas', active: true, logoUrl: '', links: [] },
  ]);
  render(<ChakraProvider theme={theme}><MemoryRouter><MallOrderEditor /></MemoryRouter></ChakraProvider>);
  fireEvent.click(await screen.findByRole('button', { name: 'Entrar a Alimentos / Bebidas, 2 negocios' }));
  fireEvent.click(screen.getByRole('button', { name: 'Entrar a Restaurantes/Sodas, 2 negocios' }));
  expect(screen.getByRole('button', { name: 'Abrir ficha de Local Guaitil' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Abrir ficha de Local Palmichal' })).toBeNull();
  const next = screen.getByRole('button', { name: 'Ruta: siguiente' });
  expect(next.hasAttribute('data-mall-reorder-id')).toBe(false);
  fireEvent.click(next);
  expect(screen.getByRole('button', { name: 'Abrir ficha de Local Palmichal' })).toBeTruthy();
});
