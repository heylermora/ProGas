export const BUSINESS_CATEGORIES = [
  'Restaurantes/Sodas', 'Comidas Rápidas', 'Pizzerías', 'Cafeterías', 'Heladerías',
  'Licoreras', 'Súperes/Pulperías', 'Tiendas', 'Joyerías', 'Zapaterías', 'Barberías',
  'Salones de Belleza', 'Veterinarias', 'Farmacias', 'Ferreterías', 'Agroinsumos',
  'Gimnasios', 'Moto Repuestos', 'Mecánicos', 'Fumigadoras', 'Otros',
] as const;

export type BusinessCategory = string;
export const DEFAULT_BUSINESS_CATEGORY: BusinessCategory = 'Otros';
// Conservado solo para leer registros históricos mientras se migran al centro comercial.
export type SponsorType = 'VIP' | 'Premium' | 'General';

interface SponsorItem {
  canton?: string;
  district?: string;
  id: string;
  name: string;
  type?: SponsorType;
  categoryId?: string;
  category: BusinessCategory;
  categories?: BusinessCategory[];
  categoryIds?: string[];
  active: boolean;
  order: number;
  logoUrl: string;
  videoUrl?: string;
  links: string[];
  description?: string;
  socialLinks?: Partial<Record<'facebook' | 'instagram' | 'tiktok' | 'whatsapp' | 'website' | 'email', string>>;
  mapsUrl?: string;
  wazeUrl?: string;
  coordinates?: string;
  directions?: string;
}

export default SponsorItem;
