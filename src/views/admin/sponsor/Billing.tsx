import { Alert, Badge, Box, Button, Flex, Heading, Input, Select, SimpleGrid, Stack, Text, useToast } from '@chakra-ui/react';
import FormField from 'components/form/FormField';
import FormModal from 'components/modal/FormModal';
import FormPageHeader from 'components/layout/FormPageHeader';
import { useEffect, useRef, useState } from 'react';
import SponsorBillingService, { BillingCycle, costaRicaToday, PaymentMethod, paymentMethods, SponsorCharge } from 'services/SponsorBillingService';
import SponsorService from 'services/SponsorService';
import SponsorItem from 'interfaces/SponsorItem';

const formatAmount = (cents: number) => new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'CRC' }).format(cents / 100);
const formatDate = (date: string) => date.split('-').reverse().join('/');
const previousDate = (date: string) => new Date(Date.parse(date + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
const cycles = { monthly: 'Mensual', yearly: 'Anual' };

export default function Billing() {
  const [items, setItems] = useState<SponsorCharge[]>([]);
  const [sponsors, setSponsors] = useState<SponsorItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [sponsorsError, setSponsorsError] = useState(false);
  const [filter, setFilter] = useState('all');
  const [form, setForm] = useState<'new' | SponsorCharge>();
  const [sponsorId, setSponsorId] = useState('');
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(costaRicaToday);
  const [method, setMethod] = useState<PaymentMethod>('SINPE Móvil');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const toast = useToast();

  useEffect(() => {
    let active = true;
    SponsorService.getAll().then(data => { if (active) setSponsors(data.filter(item => item.name)); })
      .catch(() => { if (active) setSponsorsError(true); });
    const unsubscribe = SponsorBillingService.watch(data => { setItems(data); setStatus('ready'); }, () => setStatus('error'));
    return () => { active = false; unsubscribe(); };
  }, []);

  const openForm = (next: 'new' | SponsorCharge) => {
    setSponsorId('');
    setCycle('monthly');
    setAmount('');
    setDate(costaRicaToday());
    setMethod('SINPE Móvil');
    setReference('');
    setError('');
    setForm(next);
  };

  const submit = async () => {
    if (!form || pending.current) return;
    setError('');
    if (form === 'new' && (!sponsorId || !/^\d+(?:[.,]\d{1,2})?$/.test(amount.trim()))) {
      setError('Seleccione un comercio e ingrese el monto en colones, con hasta dos decimales.');
      return;
    }
    pending.current = true;
    setBusy(true);
    try {
      if (form === 'new') {
        await SponsorBillingService.create({ sponsorId, cycle, periodStart: date, amountCents: Math.round(Number(amount.replace(',', '.')) * 100) });
      } else {
        await SponsorBillingService.pay(form.id, date, method, reference);
      }
      toast({ status: 'success', title: form === 'new' ? 'Cobro registrado' : 'Pago registrado' });
      setForm(undefined);
    } catch (err) {
      setError(err instanceof Error && err.name === 'Error' ? err.message : 'No se pudieron guardar los cambios. Intente nuevamente.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  const visible = items.filter(item => filter === 'all' || item.status === filter);
  return <Box pt={{ base: '120px', md: '80px' }} pb={8}>
    <FormPageHeader title="Cobros de comercios" back="/admin/sponsor/index"
      description="Registre cobros mensuales o anuales y confirme los pagos recibidos." />
    <Stack spacing={4}>
      <Flex gap={3} wrap="wrap" align="end" justify="space-between">
        <FormField label="Estado" maxW="240px">
          <Select value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="all">Todos</option><option value="pending">Pendientes</option><option value="paid">Pagados</option>
          </Select>
        </FormField>
        <Button colorScheme="brand" onClick={() => openForm('new')} isDisabled={status !== 'ready' || sponsors.length === 0}>Nuevo cobro</Button>
      </Flex>
      {sponsorsError && <Alert status="error">No se pudo cargar el listado de comercios.</Alert>}
      {status === 'error' ? <Alert status="error">No se pudieron cargar los cobros.</Alert> :
        status === 'loading' ? <Text role="status">Cargando cobros…</Text> :
        !visible.length ? <Text>No hay cobros con este estado.</Text> : visible.map(item =>
          <Flex key={item.id} borderWidth="1px" borderRadius="lg" p={4} gap={3} align="center" justify="space-between" wrap="wrap">
            <Stack spacing={1}>
              <Heading as="h2" size="sm">{item.sponsorName}</Heading>
              <Text fontSize="sm">{cycles[item.cycle]} · Del {formatDate(item.periodStart)} al {formatDate(previousDate(item.periodEnd))}</Text>
              {item.paidOn && <Text fontSize="sm">Pago del {formatDate(item.paidOn)} · {item.method}{item.reference ? ' · ' + item.reference : ''}</Text>}
            </Stack>
            <Flex align="center" gap={3} wrap="wrap">
              <Text fontWeight="700">{formatAmount(item.amountCents)}</Text>
              <Badge colorScheme={item.status === 'paid' ? 'green' : 'orange'}>{item.status === 'paid' ? 'Pagado' : 'Pendiente'}</Badge>
              {item.status === 'pending' && <Button size="sm" onClick={() => openForm(item)}>Registrar pago</Button>}
            </Flex>
          </Flex>)}
    </Stack>
    <FormModal title={form === 'new' ? 'Nuevo cobro' : 'Registrar pago'} isOpen={Boolean(form)} onClose={() => setForm(undefined)}
      onSubmit={submit} submitLabel={form === 'new' ? 'Guardar cobro' : 'Confirmar pago'} isSubmitting={busy}>
      <Stack spacing={4}>
        {error && <Alert status="error">{error}</Alert>}
        {form === 'new' ? <>
          <FormField label="Comercio" isRequired><Select placeholder="Seleccione un comercio" value={sponsorId} onChange={event => setSponsorId(event.target.value)}>
            {[...sponsors].sort((a, b) => a.name.localeCompare(b.name, 'es')).map(sponsor => <option key={sponsor.id} value={sponsor.id}>{sponsor.name}</option>)}
          </Select></FormField>
          <SimpleGrid columns={{ base: 1, sm: 2 }} gap={4}>
            <FormField label="Periodicidad"><Select value={cycle} onChange={event => setCycle(event.target.value as BillingCycle)}>
              <option value="monthly">Mensual</option><option value="yearly">Anual</option>
            </Select></FormField>
            <FormField label="Monto en colones" isRequired><Input inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} /></FormField>
          </SimpleGrid>
        </> : form && <Text fontWeight="700">{form.sponsorName} · {formatAmount(form.amountCents)}</Text>}
        <FormField label={form === 'new' ? 'Inicio del período' : 'Fecha de pago'} isRequired><Input type="date" value={date} onChange={event => setDate(event.target.value)} /></FormField>
        {form !== 'new' && <>
          <FormField label="Método de pago"><Select value={method} onChange={event => setMethod(event.target.value as PaymentMethod)}>
            {paymentMethods.map(value => <option key={value}>{value}</option>)}
          </Select></FormField>
          <FormField label="Referencia (opcional)"><Input maxLength={120} value={reference} onChange={event => setReference(event.target.value)} /></FormField>
        </>}
      </Stack>
    </FormModal>
  </Box>;
}
