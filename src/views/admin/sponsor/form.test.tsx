import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route } from 'react-router-dom';
import SponsorService from 'services/SponsorService';
import SponsorForm from './form';

jest.mock('hooks/useCategories', () => ({ __esModule: true, default: () => ({ categories: ['Otros', 'Tiendas'] }) }));
jest.mock('services/SponsorService', () => ({ __esModule: true, default: { create: jest.fn(), edit: jest.fn(), get: jest.fn(), nextOrder: jest.fn() } }));

const fillZone = () => {
  fireEvent.change(screen.getByLabelText(/^Cantón/), { target: { value: 'Acosta' } });
  fireEvent.change(screen.getByLabelText(/^Distrito/), { target: { value: 'Palmichal' } });
};

const showForm = (path = '/admin/sponsor/new') => {
  render(<ChakraProvider><MemoryRouter initialEntries={[path]}>
    <Route path="/admin/sponsor/new" component={SponsorForm} /><Route path="/admin/sponsor/edit/:id" component={SponsorForm} />
  </MemoryRouter></ChakraProvider>);
  if (path.endsWith('/new')) fillZone();
};

beforeEach(() => jest.clearAllMocks());

it('creates a sponsor with optional networks empty and saves location and directions', async () => {
  showForm();
  fireEvent.change(screen.getByLabelText(/Nombre del negocio/), { target: { value: 'Negocio prueba' } });
  fireEvent.change(screen.getByLabelText('Señas del negocio'), { target: { value: 'Frente al parque' } });
  expect(screen.queryByLabelText('Posición dentro de la categoría')).toBeNull();
  expect(screen.queryByLabelText('Coordenadas del negocio')).toBeNull();
  fireEvent.change(screen.getByLabelText('Enlace de Google Maps'), { target: { value: 'https://maps.app.goo.gl/local123' } });
  fireEvent.change(screen.getByLabelText('Enlace de Waze'), { target: { value: 'https://waze.com/ul?ll=9.798%2C-84.162' } });
  expect(screen.getByRole('link', { name: 'Waze' }).getAttribute('href')).toContain('ll=9.798%2C-84.162');
  fireEvent.click(screen.getByRole('button', { name: 'Guardar patrocinador' }));
  await waitFor(() => expect(SponsorService.create).toHaveBeenCalledWith(expect.objectContaining({ links: [], mapsUrl: 'https://maps.app.goo.gl/local123', directions: 'Frente al parque' })));
});

it('rejects a link from a different network and preserves fields after a failed save', async () => {
  (SponsorService.create as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  showForm();
  fireEvent.change(screen.getByLabelText(/Nombre del negocio/), { target: { value: 'Negocio prueba' } });
  const facebook = screen.getByLabelText('Facebook');
  fireEvent.change(facebook, { target: { value: 'https://instagram.com/local' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar patrocinador' }));
  expect(await screen.findByText(/Ingrese el enlace completo de Facebook/)).toBeTruthy();
  expect(SponsorService.create).not.toHaveBeenCalled();
  fireEvent.change(facebook, { target: { value: 'https://facebook.com/local' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar patrocinador' }));
  expect(await screen.findByText(/Sus cambios se conservan/)).toBeTruthy();
  expect((facebook as HTMLInputElement).value).toBe('https://facebook.com/local');
});

it.each(['data:video/mp4;base64,AAA', '<iframe src="https://www.facebook.com/plugins/video.php?href=legacy"></iframe>'])('edits historic contacts without losing extra links or an existing video: %s', async videoUrl => {
  (SponsorService.get as jest.Mock).mockResolvedValue({ id: 'one', name: 'Local', category: 'Otros', active: true, order: 2, logoUrl: '', videoUrl, links: ['https://facebook.com/local', 'https://example.com', 'https://example.org'] });
  showForm('/admin/sponsor/edit/one');
  const facebook = await screen.findByLabelText('Facebook');
  expect((facebook as HTMLInputElement).value).toBe('https://facebook.com/local');
  fireEvent.change(facebook, { target: { value: 'https://facebook.com/new-local' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar patrocinador' }));
  await waitFor(() => expect(SponsorService.edit).toHaveBeenCalledWith('one', expect.objectContaining({ videoUrl, order: 2, links: ['https://facebook.com/new-local', 'https://example.com', 'https://example.org'] })));
});

it('reveals the video error when an unsupported link is in the collapsed section', async () => {
  showForm();
  fireEvent.change(screen.getByLabelText(/Nombre del negocio/), { target: { value: 'Negocio prueba' } });
  const videoSection = screen.getByRole('button', { name: /Cómo agregar el video/ });
  fireEvent.click(videoSection);
  fireEvent.change(screen.getByLabelText('Enlace del video'), { target: { value: 'https://drive.google.com/file/d/123' } });
  fireEvent.click(videoSection);
  fireEvent.click(screen.getByRole('button', { name: 'Guardar patrocinador' }));
  expect(await screen.findByText('Use un enlace de YouTube, Vimeo o un archivo público MP4, WebM u OGG.')).toBeTruthy();
  await waitFor(() => expect(videoSection.getAttribute('aria-expanded')).toBe('true'));
  expect(SponsorService.create).not.toHaveBeenCalled();
});

it('moves an edited sponsor to the end only when its category changes', async () => {
  (SponsorService.get as jest.Mock).mockResolvedValue({ id: 'one', name: 'Local', category: 'Otros', active: true, order: 2, logoUrl: '', links: [] });
  (SponsorService.nextOrder as jest.Mock).mockResolvedValue(7);
  showForm('/admin/sponsor/edit/one');
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Tiendas' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Otros' }));
  fireEvent.click(screen.getByRole('button', { name: 'Guardar patrocinador' }));
  await waitFor(() => expect(SponsorService.edit).toHaveBeenCalledWith('one', expect.objectContaining({ category: 'Tiendas', order: 7 })));
  expect(SponsorService.nextOrder).toHaveBeenCalledWith('Tiendas');
});

it('masks WhatsApp, rejects incomplete phones and saves a usable link', async () => {
  showForm();
  fireEvent.change(screen.getByLabelText(/Nombre del negocio/), { target: { value: 'Negocio WhatsApp' } });
  const phone = screen.getByLabelText('WhatsApp');
  fireEvent.change(phone, { target: { value: '8888777' } });
  expect((phone as HTMLInputElement).value).toBe('8888-777');
  fireEvent.click(screen.getByRole('button', { name: 'Guardar patrocinador' }));
  expect(await screen.findByText(/Ingrese un número de WhatsApp válido/)).toBeTruthy();
  expect(SponsorService.create).not.toHaveBeenCalled();
  fireEvent.change(phone, { target: { value: '88887777' } });
  expect((phone as HTMLInputElement).value).toBe('8888-7777');
  fireEvent.click(screen.getByRole('button', { name: 'Guardar patrocinador' }));
  await waitFor(() => expect(SponsorService.create).toHaveBeenCalledWith(expect.objectContaining({
    socialLinks: { whatsapp: 'https://wa.me/50688887777' }, links: ['https://wa.me/50688887777'],
  })));
});

it.each(['', '   ', '\t\n', '\u00a0'])('blocks creation with a blank name: %j', async name => {
  showForm();
  fireEvent.change(screen.getByLabelText(/Nombre del negocio/), { target: { value: name } });
  fireEvent.submit(screen.getByRole('form', { name: /patrocinador/ }));
  expect(await screen.findByText('Ingrese el nombre del negocio.')).toBeTruthy();
  expect(SponsorService.create).not.toHaveBeenCalled();
});

it('requires a name when updating a legacy business and trims the corrected name', async () => {
  (SponsorService.get as jest.Mock).mockResolvedValue({ id: 'one', name: '', category: 'Otros', active: true, order: 2, logoUrl: '', links: [] });
  showForm('/admin/sponsor/edit/one');
  const name = await screen.findByLabelText(/Nombre del negocio/);
  fireEvent.submit(screen.getByRole('form', { name: /patrocinador/ }));
  expect(await screen.findByText('Ingrese el nombre del negocio.')).toBeTruthy();
  expect(SponsorService.edit).not.toHaveBeenCalled();
  fireEvent.change(name, { target: { value: '  Comercio Central  ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar patrocinador' }));
  await waitFor(() => expect(SponsorService.edit).toHaveBeenCalledWith('one', expect.objectContaining({ name: 'Comercio Central' })));
});

it('saves multiple specific categories', async () => {
  showForm();
  fireEvent.change(screen.getByLabelText(/Nombre del negocio/), { target: { value: 'Comercio mixto' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Tiendas' }));
  fireEvent.click(screen.getByRole('button', { name: 'Guardar patrocinador' }));
  await waitFor(() => expect(SponsorService.create).toHaveBeenCalledWith(expect.objectContaining({ categories: ['Otros', 'Tiendas'] })));
});

it('prevents removing every category selection', async () => {
  showForm();
  fireEvent.change(screen.getByLabelText(/Nombre del negocio/), { target: { value: 'Comercio mixto' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Otros' }));
  fireEvent.submit(screen.getByRole('form', { name: /patrocinador/ }));
  expect(await screen.findByText('Seleccione al menos una categoría específica.')).toBeTruthy();
  expect(SponsorService.create).not.toHaveBeenCalled();
});

it('preserves every saved category when editing only the name', async () => {
  (SponsorService.get as jest.Mock).mockResolvedValue({ id: 'one', name: 'Mixto', category: 'Otros', categories: ['Otros', 'Tiendas'], categoryIds: ['other-id', 'shop-id'], active: true, order: 2, logoUrl: '', links: [] });
  showForm('/admin/sponsor/edit/one');
  const name = await screen.findByLabelText(/Nombre del negocio/);
  expect((screen.getByRole('checkbox', { name: 'Tiendas' }) as HTMLInputElement).checked).toBe(true);
  fireEvent.change(name, { target: { value: 'Nuevo nombre' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar patrocinador' }));
  await waitFor(() => expect(SponsorService.edit).toHaveBeenCalledWith('one', expect.objectContaining({ name: 'Nuevo nombre', categories: ['Otros', 'Tiendas'], categoryIds: ['other-id', 'shop-id'] })));
});

it('requires a contact phone and sends the public form to the review queue', async () => {
  const service = (await import('services/PromotionService')).default;
  jest.spyOn(service, 'newId').mockReturnValue('request-1');
  const submit = jest.spyOn(service, 'submit').mockResolvedValue(undefined);
  render(<ChakraProvider><MemoryRouter><SponsorForm publicSubmission /></MemoryRouter></ChakraProvider>);
  fireEvent.change(screen.getByLabelText(/Nombre del negocio/), { target: { value: 'Comercio nuevo' } });
  fireEvent.submit(screen.getByRole('form', { name: 'Quiero promocionar mi negocio' }));
  expect(await screen.findByText('Ingrese un teléfono de Costa Rica de 8 dígitos.')).toBeTruthy();
  expect(screen.getByText('Indique el cantón.')).toBeTruthy();
  expect(screen.getByText('Indique el distrito.')).toBeTruthy();
  expect(screen.queryByLabelText('Señas del negocio')).toBeNull();
  expect(submit).not.toHaveBeenCalled();
  fillZone();
  fireEvent.change(screen.getByLabelText(/Teléfono de contacto/), { target: { value: '8888-7777' } });
  fireEvent.submit(screen.getByRole('form', { name: 'Quiero promocionar mi negocio' }));
  expect(await screen.findByText(/Está en revisión para aprobación/)).toBeTruthy();
  expect(submit).toHaveBeenCalledWith('request-1', expect.objectContaining({ name: 'Comercio nuevo', canton: 'Acosta', district: 'Palmichal', links: [] }), '88887777');
  expect(SponsorService.create).not.toHaveBeenCalled();
  jest.restoreAllMocks();
});
