import { db } from 'apiConfig';
import { collection, doc, onSnapshot, orderBy, query, runTransaction, serverTimestamp } from 'firebase/firestore';

export type BillingCycle = 'monthly' | 'yearly';
export type PaymentMethod = 'SINPE Móvil' | 'Transferencia' | 'Efectivo' | 'Otro';

export interface SponsorCharge {
  id: string;
  sponsorId: string;
  sponsorName: string;
  cycle: BillingCycle;
  amountCents: number;
  periodStart: string;
  periodEnd: string;
  status: 'pending' | 'paid';
  paidOn?: string;
  method?: PaymentMethod;
  reference?: string;
}

export const paymentMethods: PaymentMethod[] = ['SINPE Móvil', 'Transferencia', 'Efectivo', 'Otro'];

export function costaRicaToday() {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'America/Costa_Rica', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const date = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${date.year}-${date.month}-${date.day}`;
}

function validDate(value: string): boolean {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** Exclusive end date. Clamp days that are not available in the target month. */
export function billingPeriodEnd(start: string, cycle: BillingCycle): string {
  if (!validDate(start)) throw new Error('Ingrese una fecha de inicio válida.');
  const [year, month, day] = start.split('-').map(Number);
  const targetMonth = month - 1 + (cycle === 'monthly' ? 1 : 12);
  const lastDay = new Date(Date.UTC(year, targetMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, targetMonth, Math.min(lastDay, day))).toISOString().slice(0, 10);
}

const charges = () => collection(db, 'SponsorCharges');

const SponsorBillingService = {
  watch: (onChange: (items: SponsorCharge[]) => void, onError: () => void) =>
    onSnapshot(query(charges(), orderBy('periodStart', 'desc')), snapshot =>
      onChange(snapshot.docs.map(item => ({ ...item.data(), id: item.id }) as SponsorCharge)), onError),

  async create(input: Pick<SponsorCharge, 'sponsorId' | 'cycle' | 'amountCents' | 'periodStart'>) {
    if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0 || input.amountCents > 99999999999) {
      throw new Error('Ingrese un monto válido mayor a cero.');
    }
    const periodEnd = billingPeriodEnd(input.periodStart, input.cycle);
    const charge = doc(charges(), `${input.sponsorId}_${input.periodStart}`);
    const sponsor = doc(db, 'Sponsors', input.sponsorId);
    await runTransaction(db, async transaction => {
      const [current, business] = await Promise.all([transaction.get(charge), transaction.get(sponsor)]);
      if (current.exists()) throw new Error('Ya hay un cobro para ese comercio con la misma fecha de inicio.');
      const sponsorName = business.data()?.name;
      if (typeof sponsorName !== 'string' || !sponsorName.trim()) throw new Error('Seleccione un comercio registrado.');
      transaction.set(charge, { ...input, sponsorName, periodEnd, status: 'pending', createdAt: serverTimestamp() });
    });
  },

  async pay(id: string, paidOn: string, method: PaymentMethod, reference: string) {
    if (!validDate(paidOn) || paidOn > costaRicaToday()) throw new Error('Ingrese una fecha de pago válida que no sea futura.');
    if (!paymentMethods.includes(method) || reference.trim().length > 120) throw new Error('Revise el método y la referencia.');
    const charge = doc(charges(), id);
    await runTransaction(db, async transaction => {
      const current = await transaction.get(charge);
      if (current.data()?.status !== 'pending') throw new Error('Este cobro ya no está pendiente.');
      transaction.update(charge, { status: 'paid', paidOn, method, reference: reference.trim(), recordedAt: serverTimestamp() });
    });
  },
};

export default SponsorBillingService;
