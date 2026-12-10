import { businessZone, groupBusinessesByZone } from 'utils/businessZones';
import { UlaContainer } from 'components/brand/UlaResources';
import useMallReorder from 'hooks/useMallReorder';
import { sponsorCategories, hasSponsorCategory } from 'utils/sponsorCategories';
import { SocialLinksRow } from 'components/social/SocialLink';
import {
Badge,
Box,
Button,
Flex,
Heading,
Icon,
IconButton,
Image,
Input, SimpleGrid,
Stack,
Text,
useColorModeValue, useToast
} from '@chakra-ui/react';
import { keyframes } from '@emotion/react';
import AppModal from 'components/modal/AppModal';
import SponsorLocation from 'components/sponsor/SponsorLocation';
import ShareBusinessButton from 'components/sponsor/ShareBusinessButton';
import { sponsorLinks, sponsorNavigation, sponsorVideoSource } from 'utils/sponsor';
import useCategories from 'hooks/useCategories';
import SearchableCategorySelect from 'components/category/SearchableCategorySelect';
import SponsorItem from 'interfaces/SponsorItem';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
MdChevronLeft,
MdChevronRight,
MdMap, MdMyLocation, MdDragIndicator, MdHelpOutline,
MdPlayArrow,
MdStorefront,
MdViewList
} from 'react-icons/md';
import { useLocation, Prompt, Link } from 'react-router-dom';
import { categoryMapPosition } from 'utils/mallLayout';
import { findCategory } from 'utils/categories';
import { applyMallOrder, MallOrder, MallOrderService } from 'services/MallOrderService';
import { completeBusinessSettings } from 'utils/businessCategories';
import SponsorService from 'services/SponsorService';
import { PublicPage } from './PublicPage';

const CATEGORIES_PER_SECTOR = 8;
const BUSINESSES_PER_SECTOR = 8;

const astronautFloat = keyframes`
  0%, 100% { transform: translateY(0) scale(1); }
  50% { transform: translateY(-8px) scale(1.06); }
`;
const shadowPulse = keyframes`
  0%, 100% { transform: translateX(-50%) scale(.95); opacity: .38; }
  50% { transform: translateX(-50%) scale(.62); opacity: .16; }
`;
const mapArrival = keyframes`
  from { opacity: 0; transform: scale(.92); filter: blur(5px); }
  to { opacity: 1; transform: scale(1); filter: blur(0); }
`;
const stationArrival = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(103,232,249,.75); }
  70% { box-shadow: 0 0 0 16px rgba(103,232,249,0); }
  100% { box-shadow: 0 0 0 0 rgba(103,232,249,0); }
`;
const goldenActionStyles = {
  bgGradient: 'linear(135deg, #FFE29F 0%, #D4AF37 45%, #8A5A00 100%)',
  color: 'white',
  border: '2px solid',
  borderColor: 'whiteAlpha.800',
  boxShadow: '0 14px 26px rgba(184, 134, 11, .34)',
  _hover: { transform: 'translateY(-2px) scale(1.04)', filter: 'brightness(1.06)' },
  _focusVisible: { outline: '3px solid', outlineColor: 'yellow.300', outlineOffset: '3px' },
};


const videoSource = (value = '') => sponsorVideoSource(value) || value.match(/src=["']([^"']+)["']/i)?.[1] || value;
const isDirectVideo = (value = '') => value.startsWith('data:video') || /\.(mp4|webm|ogg)(?:\?|$)/i.test(value);
const businessPosition = (index: number, total: number): number[] => {
  const ring = index < 8 ? 0 : 1;
  const ringIndex = ring ? index - 8 : index;
  const ringTotal = ring ? Math.max(1, total - 8) : Math.min(total, 8);
  const angle = (ringIndex / ringTotal) * Math.PI * 2 - Math.PI / 2;
  const radiusX = ring ? 26 : 39;
  const radiusY = ring ? 24 : 36;
  return [50 + Math.cos(angle) * radiusX, 49 + Math.sin(angle) * radiusY];
};

export default function VirtualMall() { return <Mall />; }
export function MallOrderEditor() { return <Mall editing />; }

function Mall({ editing = false }: { editing?: boolean }) {
  const [order, setOrder] = useState<MallOrder>({});
  const [orderStatus, setOrderStatus] = useState('loading');
  const [draft, setDraft] = useState<MallOrder>({});
  const dirty = Object.keys(draft).length > 0;
  const displayOrder = { ...order, ...draft };
  const [saving, setSaving] = useState(false);
  const savePending = useRef(false);
  const draftRef = useRef<MallOrder>({});
  const toast = useToast();
  const loadOrder = useCallback(async () => {
    setOrderStatus('loading');
    try { setOrder(await MallOrderService.get()); setOrderStatus('ready'); }
    catch { setOrderStatus('error'); }
  }, []);
  useEffect(() => { void loadOrder(); }, [loadOrder]);
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);
  const changeOrder = editing && !saving && orderStatus === 'ready' ? (scope: string, items: string[]) => {
    if (savePending.current) return;
    draftRef.current = { ...draftRef.current, [scope]: items };
    setDraft(draftRef.current);
  } : undefined;
  const saveOrder = async () => {
    if (savePending.current || !Object.keys(draftRef.current).length) return;
    const pendingDraft = draftRef.current;
    savePending.current = true;
    setSaving(true);
    try {
      await MallOrderService.save(pendingDraft);
      setOrder(previous => ({ ...previous, ...pendingDraft }));
      draftRef.current = {};
      setDraft(draftRef.current);
      toast({ status: 'success', title: 'Orden publicado' });
    } catch { toast({ status: 'error', title: 'No se pudo guardar el orden' }); }
    finally { savePending.current = false; setSaving(false); }
  };
  const { categories, businessSettings } = useCategories('sponsors');
  const [general, setGeneral] = useState('');
  const location = useLocation();
  const [businesses, setBusinesses] = useState<SponsorItem[]>([]);
  const [loadStatus, setLoadStatus] = useState('loading');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedBusinessId, setSelectedBusinessId] = useState('');
  const [visitedBusinessIds, setVisitedBusinessIds] = useState<string[]>([]);
  const [arrivedBusinessId, setArrivedBusinessId] = useState('');
  const [dossierOpen, setDossierOpen] = useState(false);
  const stationTrigger = useRef<HTMLButtonElement | null>(null);
  const videoTrigger = useRef<HTMLButtonElement | null>(null);
  const [videoOpen, setVideoOpen] = useState(false);
  const [mobileSector, setMobileSector] = useState(0);
  const [businessSector, setBusinessSector] = useState(0);
  const [simpleView, setSimpleView] = useState(() => !editing && typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches));
  const [simpleCategory, setSimpleCategory] = useState('');
  const [simpleSearch, setSimpleSearch] = useState('');
  const [showOrderHelp, setShowOrderHelp] = useState(false);
  const travelTimer = useRef<ReturnType<typeof setTimeout>>();
  const panelBg = useColorModeValue('white', 'navy.800');

  const loadBusinesses = useCallback(() => {
    setLoadStatus('loading');
    SponsorService.getAll()
      .then((data) => {
        setBusinesses(data);
        const requestedBusinessId = new URLSearchParams(location.search).get('business');
        const requestedBusiness = requestedBusinessId
          ? data.find((business) => business.id === requestedBusinessId && business.active !== false)
          : undefined;

        if (requestedBusiness) {
          setSelectedCategory(requestedBusiness.category);
          setSelectedBusinessId(requestedBusiness.id);
          setArrivedBusinessId(requestedBusiness.id);
          setDossierOpen(true);
        }
        setLoadStatus('success');
      })
      .catch(() => { setBusinesses([]); setLoadStatus('error'); });
  }, [location.search]);

  useEffect(() => {
    loadBusinesses();
    return () => clearTimeout(travelTimer.current);
  }, [loadBusinesses]);

  const activeBusinesses = useMemo(() => businesses.filter((business) => business.active !== false), [businesses]);
  const settings = completeBusinessSettings(Array.from(new Set([...categories, ...activeBusinesses.flatMap(sponsorCategories)])), businessSettings);
  const categoryKey = (name: string) => findCategory(settings.catalog, name)?.id || name;
  settings.groups = applyMallOrder(settings.groups, displayOrder.generals, item => item.id).map(item => ({
    ...item, categories: applyMallOrder(item.categories, displayOrder['group:' + item.id], categoryKey),
  }));
  const activeCategory = simpleView ? simpleCategory : selectedCategory;
  const group = settings.groups.find(item => item.categories.includes(activeCategory)) || settings.groups.find(item => item.name === general);
  const mapCategories = group ? group.categories : settings.groups.map(item => item.name);
  const categoryScope = group ? 'group:' + group.id : 'generals';
  const mapCategoryKey = (name: string) => group ? categoryKey(name) : settings.groups.find(item => item.name === name)?.id || name;
  const reorderCategory = useMallReorder(categoryScope, mapCategories.map(mapCategoryKey), changeOrder);
  const sectorCategories = mapCategories.slice(mobileSector * CATEGORIES_PER_SECTOR, (mobileSector + 1) * CATEGORIES_PER_SECTOR);
  const categoryRows = Math.max(1, Math.ceil(sectorCategories.length / 2));
  const categoryRowHeight = Math.max(132, 88 + Math.ceil(Math.max(0, ...sectorCategories.map(name => name.length)) / 14) * 16);
  const categoryMapHeight = Math.max(560, 202 + categoryRows * categoryRowHeight + (categoryRows - 1) * 24) + (group ? 58 : 0);
  const icons = group ? settings.icons : Object.fromEntries(settings.groups.map(item => [item.name, item.icon]));
  const shownCategory = simpleView ? simpleCategory : selectedCategory;
  const businessScope = 'businesses:' + categoryKey(shownCategory);
  const orderedBusinesses = applyMallOrder(activeBusinesses, displayOrder[businessScope], item => item.id);
  const categoryBusinesses = orderedBusinesses.filter(business => hasSponsorCategory(business, selectedCategory));
  const linkedId = new URLSearchParams(location.search).get('business');
  const zoneGroups = groupBusinessesByZone(categoryBusinesses);
  const sectors = zoneGroups.flatMap(({ zone, businesses }) =>
    Array.from({ length: Math.ceil(businesses.length / BUSINESSES_PER_SECTOR) }, (_, index) => ({
      zone, businesses: businesses.slice(index * BUSINESSES_PER_SECTOR, (index + 1) * BUSINESSES_PER_SECTOR),
    })));
  const linkedSector = sectors.findIndex(sector => sector.businesses.some(item => item.id === linkedId));
  useEffect(() => { if (linkedSector >= 0) setBusinessSector(linkedSector); }, [linkedSector]);
  const selectedBusiness = categoryBusinesses.find((business) => business.id === selectedBusinessId);
  const businessSectorCount = Math.max(1, sectors.length);
  const sectorIndex = Math.min(businessSector, businessSectorCount - 1);
  const visibleSector = sectors[sectorIndex];
  const zoneIds = zoneGroups.find(group => group.zone === visibleSector?.zone)?.businesses.map(item => item.id) || [];
  const reorderBusiness = useMallReorder(businessScope + ':' + (visibleSector?.zone || ''), zoneIds, changeOrder && ((_, nextIds) => {
    const zoneMembers = new Set(zoneIds);
    let index = 0;
    changeOrder(businessScope, categoryBusinesses.map(item => zoneMembers.has(item.id) ? nextIds[index++] : item.id));
  }));
  const previousSector = sectors[sectorIndex - 1];
  const nextSector = sectors[sectorIndex + 1];
  const businessDropTargets = changeOrder && visibleSector ? {
    previous: previousSector?.zone === visibleSector.zone ? previousSector.businesses[previousSector.businesses.length - 1].id : undefined,
    next: nextSector?.zone === visibleSector.zone ? nextSector.businesses[0].id : undefined,
  } : undefined;
  const visibleBusinesses = visibleSector?.businesses || [];
  const arrivedBusiness = arrivedBusinessId === selectedBusinessId ? selectedBusiness : undefined;
  const selectedCategoryIndex = categories.indexOf(selectedCategory);
  const categoryIcon = settings.icons[selectedCategory] || '🏪';
  const contactLinks = selectedBusiness ? sponsorLinks(selectedBusiness) : [];

  const enterCategory = (category: string) => {
    if (!group) { setGeneral(category); setMobileSector(0); return; }
    setSelectedCategory(category);
    setSelectedBusinessId('');
    setArrivedBusinessId('');
    setDossierOpen(false);
    setBusinessSector(0);
  };
  const openGeneral = (name: string) => {
    clearTimeout(travelTimer.current);
    setGeneral(name); setSelectedCategory(''); setSimpleCategory(''); setMobileSector(0);
    setSelectedBusinessId(''); setArrivedBusinessId(''); setDossierOpen(false); setVideoOpen(false); setBusinessSector(0);
  };
  const returnToGalaxy = () => {
    const parentName = activeCategory ? group?.name || '' : '';
    const parentIndex = !group ? 0 : activeCategory ? group.categories.indexOf(activeCategory) : settings.groups.indexOf(group);
    const sector = Math.floor(Math.max(0, parentIndex) / CATEGORIES_PER_SECTOR);
    openGeneral(parentName); setMobileSector(sector);
  };
  const toggleView = () => {
    clearTimeout(travelTimer.current);
    if (simpleView) setSelectedCategory(simpleCategory); else setSimpleCategory(selectedCategory);
    if (group) setGeneral(group.name);
    setSelectedBusinessId(''); setArrivedBusinessId(''); setDossierOpen(false); setVideoOpen(false); setBusinessSector(0);
    setSimpleView(value => !value);
  };
  const selectBusiness = (id: string, trigger: HTMLButtonElement) => {
    stationTrigger.current = trigger;
    clearTimeout(travelTimer.current);
    setSelectedBusinessId(id);
    setVisitedBusinessIds((ids) => ids.includes(id) ? ids : [...ids, id]);
    setArrivedBusinessId('');
    setDossierOpen(false);
    travelTimer.current = setTimeout(() => { setArrivedBusinessId(id); setDossierOpen(true); }, 480);
  };
  const changeBusinessSector = (sector: number) => {
    clearTimeout(travelTimer.current);
    setBusinessSector((sector + businessSectorCount) % businessSectorCount);
    setSelectedBusinessId('');
    setArrivedBusinessId('');
    setDossierOpen(false);
  };
  return (
    <PublicPage maxW="1280px" embedded={editing} onBack={group ? returnToGalaxy : undefined}
      backLabel={group ? activeCategory ? 'Volver a categorías específicas' : 'Volver a categorías generales' : undefined}>
      {editing && <Stack spacing={2} mb={{ base: 2, md: 4 }}>
        <Prompt when={dirty} message="Tenés cambios sin guardar. ¿Querés salir?" />
        <Flex gap={2} align="center">
          <Button as={Link} to="/admin/sponsor/index" variant="ghost" leftIcon={<MdChevronLeft />}
            aria-label="Volver a Patrocinadores" size="sm" minH="44px">Volver</Button>
          <Flex align="center" gap={2} ml="auto">
            <IconButton aria-label="Ayuda para ordenar" icon={<MdHelpOutline />} variant="ghost" minW="44px" minH="44px" onClick={() => setShowOrderHelp(true)} />
            <Button colorScheme="brand" minH="44px" onClick={saveOrder} isLoading={saving} isDisabled={!dirty || orderStatus !== 'ready'}>Guardar</Button>
          </Flex>
        </Flex>
        {orderStatus === 'error' && <Button onClick={loadOrder}>Reintentar carga del orden</Button>}
        <AppModal title="Cómo ordenar el mapa" isOpen={showOrderHelp} onClose={() => setShowOrderHelp(false)}>
          <Stack spacing={3}>
            <Text>Arrastrá una tarjeta sobre otra para intercambiar sus posiciones. En celular, acercá el dedo al borde de la pantalla para desplazarte.</Text>
            <Text>Si la flecha se resalta al arrastrar, soltá la tarjeta para intercambiarla con la del borde del sector vecino. Con teclado, usá Alt y las flechas.</Text>
            <Text>Presioná Guardar para publicar el orden. Los negocios se ordenan dentro de su zona.</Text>
          </Stack>
        </AppModal>
      </Stack>}
      <Stack spacing={{ base: '10px', md: '18px' }}>
        <Box display={editing ? { base: 'none', md: 'block' } : undefined} borderRadius={{ base: '24px', md: '34px' }} overflow="hidden" p={{ base: '14px', md: '22px' }} bgGradient="linear(135deg, #0B1437 0%, #27188F 62%, #422AFB 100%)" color="white" position="relative">
          <Box position="absolute" right="-25px" top="-60px" fontSize={{ base: '140px', md: '190px' }} opacity=".11">🕹️</Box>
          <Flex position="relative" align={{ base: 'flex-start', md: 'center' }} justify="space-between" gap={{ base: '8px', md: '14px' }} direction={{ base: 'column', md: 'row' }}>
          <Stack spacing={{ base: '4px', md: '6px' }} maxW="760px" minW="0">
            <Badge w="fit-content" px="10px" py="2px" fontSize={{ base: '10px', md: 'xs' }} borderRadius="full" bg="cyan.300" color="navy.800" letterSpacing=".08em">MODO EXPLORACIÓN</Badge>
            <Heading fontSize={{ base: '22px', md: '36px' }} lineHeight="1.1">Centro Comercial Virtual</Heading>
            <Text fontSize={{ base: 'xs', md: 'md' }} lineHeight="1.4" color="whiteAlpha.900">
              <Box as="span" display={{ base: 'inline', md: 'none' }}>Elija una categoría y explore sus negocios.</Box>
              <Box as="span" display={{ base: 'none', md: 'inline' }}>Explore el mapa y descubra los negocios de cada categoría.</Box>
            </Text>
          </Stack>
          {!editing && <Button leftIcon={<Icon as={simpleView ? MdMap : MdViewList} />} bg="white" color="navy.800" borderRadius="full" size="md" minH="44px" fontSize={{ base: 'sm', md: 'md' }} px={{ base: '16px', md: '20px' }} flexShrink={0} onClick={toggleView} _hover={{ bg: 'cyan.50', transform: 'translateY(-1px)' }}>{simpleView ? 'Ver mapa interactivo' : 'Usar vista sencilla'}</Button>}
          </Flex>
        </Box>

        {simpleView && <Flex gap="8px" flexWrap="wrap">
          {!group && settings.groups.map(item => <Button key={item.id} size="sm" onClick={() => openGeneral(item.name)}><UlaContainer boxSize="24px" bg="brand.100" color="navy.900" aria-hidden="true" mr={2}>{item.icon}</UlaContainer>{item.name}</Button>)}
        </Flex>}
        {simpleView ? <SimpleMall categories={group?.categories || []} businesses={group ? orderedBusinesses.filter(business => sponsorCategories(business).some(category => group.categories.includes(category))) : orderedBusinesses} selectedCategory={simpleCategory} onCategory={setSimpleCategory} search={simpleSearch} onSearch={setSimpleSearch} /> : <Box bg={panelBg} borderRadius={{ base: '22px', md: '30px' }} p={{ base: '8px', md: '16px' }} boxShadow="xl" overflow="hidden">
          {!selectedCategory && (
            <Stack px={{ base: '6px', md: '8px' }} pb="12px" spacing="1px">
              <Heading fontSize={{ base: 'lg', md: 'xl' }}>{group?.name || 'Categorías generales'}</Heading>
              <Text color="gray.500" fontSize="xs">Seleccione una categoría para explorar su mapa.</Text>
            </Stack>
          )}

          <Box role="region" aria-label={selectedCategory ? 'Mapa de comercios' : 'Mapa de categorías'} position="relative" isolation="isolate"
            sx={{
              '& [data-mall-dragging]': { translate: 'var(--mall-drag-offset)', pointerEvents: 'none', zIndex: 10, opacity: 0.92, userSelect: 'none', boxShadow: '0 12px 28px rgba(11,20,55,.65)' },
              '& [data-mall-drop-target]': { outline: '3px solid', outlineColor: 'cyan.200', outlineOffset: '3px' },
            }} minH={{ base: selectedCategory ? '800px' : `${categoryMapHeight}px`, md: '640px' }} borderRadius={{ base: '18px', md: '26px' }} overflow="hidden" bg="radial-gradient(circle at 50% 46%, #4338CA 0%, #1E1B4B 38%, #070B1F 78%)" _before={{ content: '""', position: 'absolute', inset: 0, opacity: .75, bgImage: 'radial-gradient(circle at 12% 20%, #fff 0 1px, transparent 2px), radial-gradient(circle at 70% 35%, #fff 0 1px, transparent 2px), radial-gradient(circle at 42% 88%, #fff 0 1.5px, transparent 2.5px)', bgSize: '42px 42px, 58px 58px, 73px 73px' }}>
            <Box display={{ base: 'block', md: 'none' }} position="absolute" top="120px" bottom="132px" left="50%" borderLeft="1px dashed" borderColor="cyan.300" opacity=".4" pointerEvents="none" />
            <Box position="absolute" inset="8%" border="1px dashed" borderColor="cyan.200" borderRadius="45%" opacity=".24" />
            <Box position="absolute" inset="21%" border="1px dashed" borderColor="purple.200" borderRadius="44%" opacity=".2" />

            {loadStatus === 'loading' && <MapStatus icon="📡" title="Escaneando la galaxia" description="Buscando estaciones comerciales…" />}
            {loadStatus === 'error' && <MapStatus icon="⚠️" title="Se perdió la señal" description="No pudimos cargar los negocios." action="Reintentar" onAction={loadBusinesses} />}
            {loadStatus === 'success' && (
              <Box key={selectedCategory || 'galaxy'} position="absolute" inset="0" animation={`${mapArrival} .38s ease-out`}>
                {!selectedCategory ? (
                  <CategoryMap reorder={changeOrder ? reorderCategory : undefined} categoryKey={mapCategoryKey} icons={icons} categories={mapCategories} onBack={group ? returnToGalaxy : undefined} businesses={group ? activeBusinesses : activeBusinesses.flatMap(business => settings.groups.filter(item => sponsorCategories(business).some(category => item.categories.includes(category))).map(item => ({ ...business, category: item.name, categories: [item.name] })))} mobileSector={mobileSector} onSectorChange={setMobileSector} onSelect={enterCategory} />
                ) : (
                  <BusinessMap zone={visibleSector?.zone} reorder={changeOrder ? reorderBusiness : undefined} dropTargets={businessDropTargets} businesses={visibleBusinesses} totalBusinesses={categoryBusinesses.length} category={selectedCategory} categoryIcon={categoryIcon} selectedId={selectedBusinessId} visitedIds={visitedBusinessIds} sector={sectorIndex} sectorCount={businessSectorCount} onSectorChange={changeBusinessSector} onSelect={selectBusiness} />
                )}
                <Astronaut hasBackControl={Boolean(group)} selectedCategory={selectedCategory} selectedCategoryIndex={selectedCategoryIndex} selectedBusiness={selectedBusiness} businesses={visibleBusinesses} travelling={Boolean(selectedBusiness && !arrivedBusiness)} />
              </Box>
            )}

            {loadStatus === 'success' && selectedCategory && categoryBusinesses.length === 0 && (
              <Stack position="absolute" left="50%" bottom="10%" transform="translateX(-50%)" align="center" textAlign="center" color="white" zIndex={3} w="80%" pointerEvents="none">
                <Text fontSize="38px">🛰️</Text>
                <Heading fontSize="xl">No hay estaciones disponibles</Heading>
                <Text color="whiteAlpha.700" fontSize="sm">Use el botón Volver para explorar otra categoría.</Text>
              </Stack>
            )}

            {loadStatus === 'success' && arrivedBusiness && (
              <BusinessDossier
                business={arrivedBusiness}
                key={arrivedBusiness.id}
                isOpen={dossierOpen}
                finalFocusRef={stationTrigger}
                contactLinks={contactLinks}
                onClose={() => { setDossierOpen(false); setVideoOpen(false); }}
                onVideo={(trigger) => { videoTrigger.current = trigger; setVideoOpen(true); }}
              />
            )}
          </Box>
        </Box>}
      </Stack>

      <AppModal finalFocusRef={videoTrigger} isOpen={videoOpen} onClose={() => setVideoOpen(false)} size="4xl" appearance="media" title={arrivedBusiness?.name || 'Video del negocio'}>
            {isDirectVideo(arrivedBusiness?.videoUrl || '') ? (
              <Box as="video" aria-label={`Video de ${arrivedBusiness?.name || 'negocio'}`} src={arrivedBusiness?.videoUrl} controls autoPlay playsInline w="100%" maxH="60vh" borderRadius="16px" />
            ) : (
              <Box as="iframe" title={`Video de ${arrivedBusiness?.name || 'negocio'}`} src={videoSource(arrivedBusiness?.videoUrl)} w="100%" h={{ base: '220px', md: '440px' }} maxH="60vh" border="0" borderRadius="16px" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
            )}
      </AppModal>
    </PublicPage>
  );
}

function SimpleMall({ categories, businesses, selectedCategory, onCategory, search, onSearch }: { categories: string[]; businesses: SponsorItem[]; selectedCategory: string; onCategory: (category: string) => void; search: string; onSearch: (search: string) => void }) {
  const muted = useColorModeValue('gray.600', 'gray.400');
  const border = useColorModeValue('gray.200', 'whiteAlpha.200');
  const surface = useColorModeValue('white', 'navy.800');
  const term = search.trim().toLocaleLowerCase('es');
  const visible = businesses.filter((business) => (!selectedCategory || hasSponsorCategory(business, selectedCategory))
    && (!term || [business.name, business.description, businessZone(business), ...sponsorCategories(business)].some((value) => String(value || '').toLocaleLowerCase('es').includes(term))));
  return (
    <Box bg={surface} borderRadius={{ base: '22px', md: '30px' }} p={{ base: '18px', md: '26px' }} boxShadow="lg">
      <Stack spacing="20px">
        <Box><Heading fontSize={{ base: '2xl', md: '3xl' }}>Directorio de negocios</Heading><Text color={muted} mt="5px">Seleccione una categoría o busque un negocio por nombre.</Text></Box>
        <Input aria-label="Buscar negocio" size="lg" value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Buscar negocio o servicio" />
        {categories.length > 0 && <Flex align="center" gap={3}><UlaContainer aria-hidden="true"><Icon as={MdViewList} boxSize={5} /></UlaContainer><Box flex="1"><SearchableCategorySelect preserveOrder categories={categories} value={selectedCategory} onChange={onCategory} /></Box></Flex>}
        <Text fontWeight="700">{visible.length} {visible.length === 1 ? 'negocio encontrado' : 'negocios encontrados'}</Text>
        {visible.length ? groupBusinessesByZone(visible).map(({ zone, businesses }) => <Stack as="section" key={zone} spacing={3}>
          <Heading as="h3" size="md">{zone || 'Zona sin registrar'}</Heading>
          <SimpleGrid columns={{ base: 1, md: 2 }} spacing="14px">{businesses.map((business) => {
          const links = sponsorLinks(business);
          return <Box key={business.id} border="1px solid" borderColor={border} borderRadius="20px" p={{ base: '16px', md: '18px' }}>
            <Flex gap="14px" align="center">
              <Stack spacing={1} align="center" w="96px" flexShrink={0}>
                <Flex boxSize="64px" borderRadius="16px" bg="gray.50" align="center" justify="center" p="8px">
                  {business.logoUrl ? <Image src={business.logoUrl} alt={`Logo de ${business.name || 'negocio'}`} maxW="100%" maxH="100%" objectFit="contain" /> : <Icon as={MdStorefront} boxSize="30px" color="brand.500" />}
                </Flex>
                {businessZone(business) && <Text fontSize="xs" align="center" color={muted}>{businessZone(business)}</Text>}
              </Stack>
              <Box minW={0}>
                <Heading fontSize="lg">{business.name || 'Negocio local'}</Heading>
                <Flex mt="5px" gap={1} wrap="wrap">{sponsorCategories(business).map(category => <Badge key={category} colorScheme="purple" whiteSpace="normal">{category}</Badge>)}</Flex>
              </Box>
            </Flex>
            {business.description && <Text color={muted} fontSize="sm" lineHeight="1.6" mt="12px">{business.description}</Text>}
            <SponsorLocation sponsor={business} />
            {links.length > 0 && <SocialLinksRow links={links} businessId={business.id} source="mall" label={`Redes sociales de ${business.name}`} />}
          </Box>;
        })}</SimpleGrid></Stack>) : <Box textAlign="center" py="40px"><Icon as={MdStorefront} boxSize="42px" color="gray.300" /><Text fontWeight="800" mt="10px">No encontramos negocios</Text><Text color={muted}>Probá con otra categoría o borrá la búsqueda.</Text></Box>}
      </Stack>
    </Box>
  );
}

// Mobile stations use a dedicated grid; the cockpit has its own reserved area.
function FlightControls({ sector, sectorCount, onPrevious, onNext, label, mobileOnly = false, dropTargets }: { dropTargets?: { previous?: string; next?: string }; sector: number; sectorCount: number; onPrevious: () => void; onNext: () => void; label: string; mobileOnly?: boolean }) {
  return (
    <Flex as="nav" aria-label={label} display={mobileOnly ? { base: 'flex', md: 'none' } : 'flex'} position="absolute" bottom="12px" left="12px" right="12px" h="84px" align="center" justify="space-between" gap="8px" px={{ base: '10px', md: '20px' }} borderRadius="20px" bg="linear-gradient(180deg, #162642, #080E26)" border="1px solid" borderColor="cyan.300" boxShadow="inset 0 2px 0 rgba(103,232,249,.25), 0 0 18px rgba(34,211,238,.12)" zIndex={6}>
      <IconButton data-mall-reorder-id={dropTargets?.previous} title={dropTargets?.previous ? "Soltá para intercambiar con la última tarjeta del sector anterior" : undefined} aria-label={`${label}: anterior`} icon={<Icon as={MdChevronLeft} boxSize="30px" />} onClick={onPrevious} isDisabled={sectorCount <= 1} flexShrink={0} w="52px" h="52px" borderRadius="full" bg="#0B1630" color="cyan.200" border="2px solid" borderColor="cyan.400" boxShadow="inset 0 -5px 0 rgba(0,0,0,.5), 0 0 12px rgba(34,211,238,.18)" _hover={{ bg: 'cyan.900' }} _focusVisible={{ outline: '3px solid white', outlineOffset: '3px' }} />
      <Stack spacing="1px" align="center" minW={0} textAlign="center" flex="1" role="status" aria-live="polite">
        <Text color="cyan.200" fontSize="9px" letterSpacing=".08em" fontWeight="900" whiteSpace="nowrap">CABINA DE MANDO</Text>
        <Text color="white" fontSize="sm" fontWeight="800">{label} {sector + 1} / {sectorCount}</Text>
      </Stack>
      <IconButton data-mall-reorder-id={dropTargets?.next} title={dropTargets?.next ? "Soltá para intercambiar con la primera tarjeta del sector siguiente" : undefined} aria-label={`${label}: siguiente`} icon={<Icon as={MdChevronRight} boxSize="30px" />} onClick={onNext} isDisabled={sectorCount <= 1} flexShrink={0} w="52px" h="52px" borderRadius="full" bg="#0B1630" color="cyan.200" border="2px solid" borderColor="cyan.400" boxShadow="inset 0 -5px 0 rgba(0,0,0,.5), 0 0 12px rgba(34,211,238,.18)" _hover={{ bg: 'cyan.900' }} _focusVisible={{ outline: '3px solid white', outlineOffset: '3px' }} />
    </Flex>
  );
}

function CategoryMap({ icons, categories, businesses, mobileSector, onSectorChange, onSelect, onBack, reorder, categoryKey }: { categoryKey: (name: string) => string; reorder?: (id: string) => React.ButtonHTMLAttributes<HTMLButtonElement>; onBack?: () => void; icons: Record<string, string>; categories: string[]; businesses: SponsorItem[]; mobileSector: number; onSectorChange: (sector: number) => void; onSelect: (category: string) => void }) {
  const sectorCount = Math.max(1, Math.ceil(categories.length / CATEGORIES_PER_SECTOR));
  const visibleCount = categories.slice(mobileSector * CATEGORIES_PER_SECTOR, (mobileSector + 1) * CATEGORIES_PER_SECTOR).length;
  return (
    <>
      <Text display={onBack ? 'none' : { base: 'block', md: 'none' }} position="absolute" top="20px" left="20px" right="20px" color="cyan.100" textAlign="center" fontWeight="800">Comercios y profesionales</Text>
      <FlightControls dropTargets={reorder ? {
        previous: mobileSector > 0 ? categoryKey(categories[mobileSector * CATEGORIES_PER_SECTOR - 1]) : undefined,
        next: mobileSector + 1 < sectorCount ? categoryKey(categories[(mobileSector + 1) * CATEGORIES_PER_SECTOR]) : undefined,
      } : undefined} sector={mobileSector} sectorCount={sectorCount} label="Sector" mobileOnly={sectorCount <= 1} onPrevious={() => onSectorChange((mobileSector - 1 + sectorCount) % sectorCount)} onNext={() => onSectorChange((mobileSector + 1) % sectorCount)} />
      <Box display={{ base: 'grid', md: 'contents' }} position={{ base: 'absolute', md: 'static' }} top={onBack ? "128px" : "70px"} bottom="132px" left="16px" right="16px" gridTemplateColumns="repeat(2, minmax(0, 1fr))" gridTemplateRows={`repeat(${Math.max(1, Math.ceil(visibleCount / 2))}, minmax(0, 1fr))`} columnGap="44px" rowGap="24px" alignItems="center">
        {categories.map((category, index) => {
          const total = businesses.filter((business) => hasSponsorCategory(business, category)).length;
          const categorySector = Math.floor(index / CATEGORIES_PER_SECTOR);
          const mobileIndex = index % CATEGORIES_PER_SECTOR;
          const [left, top] = categoryMapPosition(mobileIndex, visibleCount);
          return (
            <Button key={category} {...reorder?.(categoryKey(category))} cursor={reorder ? "grab" : undefined} style={reorder ? { touchAction: "none" } : undefined} aria-label={`Entrar a ${category}, ${total} negocios`} position={{ base: 'relative', md: 'absolute' }} left={{ base: 'auto', md: `${left}%` }} top={{ base: 'auto', md: `${onBack ? top * .8 + 12 : top}%` }} transform={{ base: 'none', md: 'translate(-50%, -50%)' }} gridColumn={visibleCount % 2 === 1 && mobileIndex === visibleCount - 1 ? '1 / -1' : undefined} justifySelf="center" w={{ base: visibleCount === 1 ? '170px' : 'min(100%, 152px)', md: '128px' }} h="auto" minH={{ base: '128px', md: '118px' }} minW="0" px="8px" py="12px" variant="unstyled" bg="whiteAlpha.900" color="navy.800" border="2px solid white" borderRadius="28px" boxShadow="0 0 0 5px rgba(167,139,250,.12), 0 0 22px rgba(167,139,250,.35)" onClick={() => onSelect(category)} display={categorySector === mobileSector ? 'flex' : 'none'} flexDirection="column" alignItems="center" justifyContent="center" zIndex={2} _hover={{ bg: 'cyan.50' }} _focusVisible={{ outline: '3px solid', outlineColor: 'cyan.200', outlineOffset: '4px' }}>
              {reorder && <Icon as={MdDragIndicator} position="absolute" top={1} left={1} boxSize={5} />}
              <UlaContainer boxSize="48px" bg="brand.100" color="navy.900" fontSize="29px" aria-hidden="true">{icons[category] || '🏪'}</UlaContainer>
              <Text mt="8px" w="100%" flexShrink={0} whiteSpace="normal" overflowWrap="anywhere" lineHeight="1.3" fontSize="12px" fontWeight="800">{category}</Text>
              {total > 0 && <Badge position="absolute" right="5px" top="5px" minW="22px" fontSize="10px" borderRadius="full" colorScheme="purple">{total}</Badge>}
            </Button>
          );
        })}
      </Box>
    </>
  );
}

function BusinessMap({ zone, businesses, totalBusinesses, category, categoryIcon, selectedId, visitedIds, sector, sectorCount, onSectorChange, onSelect, reorder, dropTargets }: { zone?: string; dropTargets?: { previous?: string; next?: string }; reorder?: (id: string) => React.ButtonHTMLAttributes<HTMLButtonElement>; businesses: SponsorItem[]; totalBusinesses: number; category: string; categoryIcon: string; selectedId?: string; visitedIds: string[]; sector: number; sectorCount: number; onSectorChange: (sector: number) => void; onSelect: (id: string, trigger: HTMLButtonElement) => void }) {
  return (
    <>
      <Stack position="absolute" top="12px" left="16px" right="16px" align="flex-start" spacing="10px" zIndex={6}>
        <Flex w="100%" gap="6px" align="center" justify="space-between" aria-label={`${totalBusinesses} negocios en esta zona`}>
          <Text color="white" fontWeight="800" fontSize="xs" noOfLines={1}>{categoryIcon} {zone || category}</Text>
          <Badge flexShrink={0} bg="rgba(103,232,249,.12)" color="cyan.100" borderRadius="full" px="8px" fontSize="9px">{businesses.filter((business) => visitedIds.includes(business.id)).length} / {businesses.length} EXPLORADAS</Badge>
        </Flex>
      </Stack>
      <Stack display={{ base: 'none', md: 'flex' }} position="absolute" left="50%" top="46%" transform="translate(-50%, -50%)" w="140px" align="center" textAlign="center" color="yellow.100" pointerEvents="none">
        <Text fontSize="38px">{categoryIcon}</Text><Text fontWeight="900" fontSize="sm">{category}</Text>
      </Stack>
      <FlightControls dropTargets={dropTargets} sector={sector} sectorCount={sectorCount} label="Ruta" onPrevious={() => onSectorChange(sector - 1)} onNext={() => onSectorChange(sector + 1)} />
      <Box display={{ base: 'grid', md: 'contents' }} position={{ base: 'absolute', md: 'static' }} top="112px" bottom="132px" left="16px" right="16px" gridTemplateColumns="repeat(2, minmax(0, 1fr))" gridTemplateRows={`repeat(${Math.max(1, Math.ceil(businesses.length / 2))}, minmax(0, 1fr))`} columnGap="44px" rowGap="24px" alignItems="center">
        {businesses.map((business, index) => {
          const [left, top] = businessPosition(index, businesses.length);
          const selected = business.id === selectedId;
          const visited = visitedIds.includes(business.id);
          return (
            <Button key={business.id} {...reorder?.(business.id)} cursor={reorder ? "grab" : undefined} style={reorder ? { touchAction: "none" } : undefined} aria-label={`Abrir ficha de ${business.name || 'negocio'}`} position={{ base: 'relative', md: 'absolute' }} left={{ base: 'auto', md: `${left}%` }} top={{ base: 'auto', md: `${top * .68 + 16}%` }} transform={{ base: 'none', md: 'translate(-50%, -50%)' }} gridColumn={businesses.length % 2 === 1 && index === businesses.length - 1 ? '1 / -1' : undefined} justifySelf="center" w={{ base: businesses.length === 1 ? '180px' : 'min(100%, 150px)', md: '116px' }} h={{ base: '112px', md: '104px' }} minW="0" p="6px" variant="unstyled" bg={selected ? 'cyan.100' : 'white'} color="navy.800" border="2px solid" borderColor={selected ? 'cyan.300' : visited ? 'purple.300' : 'white'} borderRadius="30%" boxShadow={selected ? '0 0 0 3px rgba(103,232,249,.25), 0 0 20px #67E8F9' : '0 0 0 4px rgba(167,139,250,.12), 0 10px 25px rgba(0,0,0,.3)'} animation={selected ? `${stationArrival} .7s ease-out` : undefined} onClick={(event) => onSelect(business.id, event.currentTarget)} display="flex" flexDirection="column" alignItems="center" justifyContent="center" zIndex={2} _hover={{ bg: 'cyan.50' }} _focusVisible={{ outline: '3px solid', outlineColor: 'cyan.200', outlineOffset: '4px' }}>
              {reorder && <Icon as={MdDragIndicator} position="absolute" top={1} left={1} boxSize={5} />}
              <Flex w="100%" h={businessZone(business) ? { base: '57px', md: '48px' } : { base: '78px', md: '70px' }} align="center" justify="center">
                {business.logoUrl ? <Image src={business.logoUrl} alt="" draggable={false} w="100%" h="100%" objectFit="contain" /> : <Icon as={MdStorefront} boxSize="48px" color="brand.500" />}
              </Flex>
              {businessZone(business) && <Text w="100%" noOfLines={2} whiteSpace="normal" fontSize="9px" lineHeight="1.1">{businessZone(business)}</Text>}
              {business.name && <Text mt="4px" w="100%" noOfLines={1} fontSize={{ base: '11px', md: '12px' }} fontWeight="900">{business.name}</Text>}
            </Button>
          );
        })}
      </Box>
    </>
  );
}

function MapStatus({ icon, title, description, action, onAction }: { icon: React.ReactNode; title: string; description: string; action?: string; onAction?: () => void }) {
  return (
    <Stack position="absolute" left="50%" top="50%" transform="translate(-50%, -50%)" zIndex={7} align="center" textAlign="center" color="white" w="82%" spacing="7px">
      <Text fontSize="48px" animation={`${astronautFloat} 1.5s ease-in-out infinite`}>{icon}</Text>
      <Heading fontSize={{ base: 'lg', md: '2xl' }}>{title}</Heading>
      <Text color="whiteAlpha.700" fontSize="sm">{description}</Text>
      {action && <Button mt="6px" size="sm" borderRadius="full" {...goldenActionStyles} onClick={onAction}>{action}</Button>}
    </Stack>
  );
}

function Astronaut({ hasBackControl, selectedCategory, selectedCategoryIndex, selectedBusiness, businesses, travelling }: { hasBackControl?: boolean; selectedCategory: string; selectedCategoryIndex: number; selectedBusiness?: SponsorItem; businesses: SponsorItem[]; travelling: boolean }) {
  let position = selectedCategory ? [50, 49] : [50, 50];
  if (!selectedCategory) position = [50, 36];
  else if (selectedBusiness) position = businessPosition(Math.max(0, businesses.findIndex((item) => item.id === selectedBusiness.id)), Math.min(businesses.length, 16));
  else if (selectedCategoryIndex >= 0) position = [50, 60];
  const index = Math.max(0, businesses.findIndex((business) => business.id === selectedBusiness?.id));
  const rows = Math.max(1, Math.ceil(businesses.length / 2));
  const fraction = (Math.floor(index / 2) + .5) / rows;
  const centered = businesses.length % 2 === 1 && index === businesses.length - 1;
  const mobileTop = selectedBusiness ? `calc(${fraction * 100}% + ${112 - fraction * 244 + (centered ? 82 : 0)}px)` : selectedCategory ? '112px' : hasBackControl ? '100px' : '70px';
  return (
    <Stack aria-label={selectedBusiness ? `Astronauta en ${selectedBusiness.name}` : 'Astronauta listo para explorar'} position="absolute" left={{ base: '50%', md: `${position[0]}%` }} top={{ base: mobileTop, md: `${Math.min(position[1] * .78 + 16, 78)}%` }} transform="translate(-50%, -50%)" w={{ base: '40px', md: '106px' }} align="center" spacing="0" zIndex={4} transition="left .55s cubic-bezier(.2,.8,.2,1), top .55s cubic-bezier(.2,.8,.2,1)" pointerEvents="none" sx={{ '@media (prefers-reduced-motion: reduce)': { transition: 'none', '& *': { animation: 'none' } } }}>
      <Badge display={{ base: 'none', md: 'block' }} whiteSpace="nowrap" colorScheme="red" borderRadius="full" fontSize={{ base: '8px', md: '10px' }}><Icon as={MdMyLocation} mr="3px" /> {travelling ? 'EN RUTA' : 'ESTÁS AQUÍ'}</Badge>
      <Box position="relative" w={{ base: '36px', md: '62px' }} h={{ base: '40px', md: '52px' }} display="flex" justifyContent="center">
        <Box position="absolute" bottom="1px" left="50%" w="38px" h="10px" borderRadius="full" bg="blackAlpha.500" animation={`${shadowPulse} 1s ease-in-out infinite`} />
        <Box position="relative" zIndex={1} animation={`${astronautFloat} 1s ease-in-out infinite`} fontSize={{ base: '32px', md: '45px' }} lineHeight="1">🧑‍🚀</Box>
      </Box>
    </Stack>
  );
}

function BusinessDossier({ business, isOpen, finalFocusRef, contactLinks, onClose, onVideo }: { business: SponsorItem; isOpen: boolean; finalFocusRef: React.RefObject<HTMLButtonElement>; contactLinks: string[]; onClose: () => void; onVideo: (trigger: HTMLButtonElement) => void }) {
  const [expanded, setExpanded] = useState(false);
  const hasLocation = Boolean(business.directions || sponsorNavigation(business.coordinates, business.mapsUrl, business.wazeUrl));
  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      finalFocusRef={finalFocusRef.current ? finalFocusRef : undefined}
      appearance="media"
      placement="station"
      title={<Flex align="center" gap="14px" pr="4px">
        <Stack spacing={1} align="center" maxW="120px" flexShrink={0}>
        <Flex boxSize="80px" flexShrink={0} bg="white" borderRadius="20px" p="6px" align="center" justify="center">
          {business.logoUrl ? <Image src={business.logoUrl} alt={`Logo de ${business.name || 'negocio'}`} w="100%" h="100%" objectFit="contain" /> : <Icon as={MdStorefront} boxSize="44px" color="brand.500" />}
        </Flex>
        {businessZone(business) && <Text fontSize="xs" align="center" fontWeight="500">{businessZone(business)}</Text>}
        </Stack>
        <Text minW="0" overflowWrap="anywhere">{business.name || 'Negocio local'}</Text>
      </Flex>}
      description={business.category ? `ESTACIÓN · ${sponsorCategories(business).join(' · ')}` : 'ESTACIÓN'}
      footer={<Flex direction={{ base: 'column', md: 'row' }} gap={2}><ShareBusinessButton businessId={business.id} name={business.name} /><Button onClick={onClose} flex="1.4" minW={0} minH="44px" fontSize="sm" leftIcon={<MdChevronLeft />} bg="cyan.200" color="navy.900" borderRadius="full" _hover={{ bg: 'cyan.100' }}>Seguir explorando</Button></Flex>}
    >
      <Stack spacing="20px">
        {business.description && <Box>
          <Text fontSize="sm" lineHeight="1.6" color="whiteAlpha.900" whiteSpace="pre-line" overflowWrap="anywhere">{!expanded && business.description.length > 180 ? `${business.description.slice(0, 180).trimEnd()}…` : business.description}</Text>
          {business.description.length > 180 && <Button variant="link" color="cyan.200" minH="44px" fontSize="sm" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>{expanded ? 'Ver menos' : 'Ver más'}</Button>}
        </Box>}
        {contactLinks.length > 0 && <Box>
          <Text fontSize="xs" fontWeight="700" letterSpacing=".06em" color="cyan.100">CONTACTO DEL NEGOCIO</Text>
          <SocialLinksRow links={contactLinks} businessId={business.id} source="mall" label={`Redes sociales de ${business.name}`} size="regular" />
        </Box>}
        {hasLocation && <Box borderTop="1px solid" borderColor="whiteAlpha.200" pt="16px">
          <Text fontSize="sm" fontWeight="700">Cómo llegar</Text>
          <SponsorLocation sponsor={business} />
        </Box>}
        {business.videoUrl && <Button onClick={(event) => onVideo(event.currentTarget)} leftIcon={<MdPlayArrow />} variant="outline" color="cyan.100" borderColor="whiteAlpha.400" minH="44px" borderRadius="full" _hover={{ bg: 'whiteAlpha.100' }}>Ver video del negocio</Button>}
      </Stack>
    </AppModal>
  );
}
