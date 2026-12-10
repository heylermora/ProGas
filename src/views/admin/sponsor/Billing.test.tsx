import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SponsorBillingService from 'services/SponsorBillingService';
import SponsorService from 'services/SponsorService';
import Billing from './Billing';

jest.mock('services/SponsorService', () => ({ __esModule: true, default: { getAll: jest.fn() } }));
jest.mock('services/SponsorBillingService', () => ({
  __esModule: true,
  default: { watch: jest.fn(), create: jest.fn(), pay: jest.fn() },
  costaRicaToday: () => '2026-12-07',
  paymentMethods: ['SINPE Móvil', 'Transferencia'],
}));

it('lets an administrator create an annual charge and record a pending payment', async () => {
  (SponsorService.getAll as jest.Mock).mockResolvedValue([{ id: 'local', name: 'Comercio local' }]);
  (SponsorBillingService.watch as jest.Mock).mockImplementation(onChange => {
    onChange([{ id: 'charge', sponsorId: 'local', sponsorName: 'Comercio local', cycle: 'monthly', amountCents: 250000,
      periodStart: '2026-11-07', periodEnd: '2026-12-07', status: 'pending' }]);
    return jest.fn();
  });
  render(<ChakraProvider><MemoryRouter><Billing /></MemoryRouter></ChakraProvider>);
  const newCharge = await screen.findByRole('button', { name: 'Nuevo cobro' });
  await waitFor(() => expect((newCharge as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(newCharge);
  fireEvent.change(await screen.findByLabelText(/^Comercio/), { target: { value: 'local' } });
  fireEvent.change(screen.getByLabelText('Periodicidad'), { target: { value: 'yearly' } });
  fireEvent.change(screen.getByLabelText(/^Monto en colones/), { target: { value: '24000,50' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cobro' }));
  await waitFor(() => expect(SponsorBillingService.create).toHaveBeenCalledWith({
    sponsorId: 'local', cycle: 'yearly', amountCents: 2400050, periodStart: '2026-12-07',
  }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'Registrar pago' }));
  fireEvent.change(await screen.findByLabelText('Referencia (opcional)'), { target: { value: 'RC-123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar pago' }));
  await waitFor(() => expect(SponsorBillingService.pay).toHaveBeenCalledWith('charge', '2026-12-07', 'SINPE Móvil', 'RC-123'));
});
