import { MODELOS_3D } from './modelosUrls';

export interface ProductCatalogEntry {
  id: string;
  name: string;
  unitPrice: number;
  boxUnits: number;
  icon: string;
  modelUrl: string;
}

export interface FurnitureCatalogEntry {
  id: string;
  name: string;
  model: string;
  buyPrice: number;
  sellPrice: number;
  icon: string;
  canChangeColor: boolean;
  halfWidth: number;
  halfDepth: number;
}

export interface ProductMetaverseSize {
  width: number;
  height: number;
  depth: number;
  maxFootprint: number;
}

const PRODUCT_METAVERSE_SIZES: Record<string, Omit<ProductMetaverseSize, 'maxFootprint'>> = {
  prod_leche: { width: 0.075, height: 0.24, depth: 0.075 },
  prod_arroz: { width: 0.13, height: 0.22, depth: 0.05 },
  prod_agua: { width: 0.085, height: 0.26, depth: 0.085 },
  prod_arroz_grano: { width: 0.12, height: 0.18, depth: 0.06 },
  prod_arveja: { width: 0.12, height: 0.16, depth: 0.07 },
  prod_atun: { width: 0.085, height: 0.037, depth: 0.085 },
  prod_avena: { width: 0.14, height: 0.24, depth: 0.08 },
  prod_frijol: { width: 0.13, height: 0.19, depth: 0.06 },
  prod_frijol_enlatado: { width: 0.075, height: 0.11, depth: 0.075 },
  prod_fruta_enlata: { width: 0.075, height: 0.11, depth: 0.075 },
  prod_garbanzo: { width: 0.12, height: 0.18, depth: 0.06 },
  prod_granada_madura: { width: 0.09, height: 0.09, depth: 0.09 },
  prod_granada_verde: { width: 0.09, height: 0.09, depth: 0.09 },
  prod_jabon_polvo_1: { width: 0.16, height: 0.24, depth: 0.08 },
  prod_jabon_polvo_2: { width: 0.16, height: 0.24, depth: 0.08 },
  prod_jabon_polvo_3: { width: 0.16, height: 0.24, depth: 0.08 },
  prod_lentejas: { width: 0.13, height: 0.19, depth: 0.06 },
  prod_mandarina_madura: { width: 0.07, height: 0.07, depth: 0.07 },
  prod_mandarina_verde: { width: 0.07, height: 0.07, depth: 0.07 },
  prod_mango_maduro: { width: 0.1, height: 0.1, depth: 0.09 },
  prod_mango_verde: { width: 0.1, height: 0.1, depth: 0.09 },
  prod_naranja_madura: { width: 0.075, height: 0.075, depth: 0.075 },
  prod_naranja_verde: { width: 0.075, height: 0.075, depth: 0.075 },
  prod_platano_maduro: { width: 0.18, height: 0.12, depth: 0.06 },
  prod_platano_verde: { width: 0.18, height: 0.12, depth: 0.06 },
  prod_salchichas_lata: { width: 0.075, height: 0.11, depth: 0.075 },
  prod_sardinas: { width: 0.12, height: 0.035, depth: 0.08 },
  prod_uvas_maduras: { width: 0.16, height: 0.19, depth: 0.12 },
  prod_uvas_verdes: { width: 0.16, height: 0.19, depth: 0.12 },
  prod_gaseosa_1: { width: 0.075, height: 0.28, depth: 0.075 },
  prod_gaseosa_2: { width: 0.075, height: 0.28, depth: 0.075 },
  prod_gaseosa_3: { width: 0.075, height: 0.28, depth: 0.075 },
};

const DEFAULT_PRODUCT_METAVERSE_SIZE = { width: 0.12, height: 0.16, depth: 0.1 };

export const PRODUCT_CATALOG: ProductCatalogEntry[] = [
  { id: 'prod_leche', name: 'Leche entera 1 L', unitPrice: 3800, boxUnits: 6, icon: '🥛', modelUrl: MODELOS_3D.cajaLeche },
  { id: 'prod_arroz', name: 'Arroz Diana 1 kg', unitPrice: 4200, boxUnits: 12, icon: '🌾', modelUrl: MODELOS_3D.bolsaArroz },
  { id: 'prod_agua', name: 'Agua embotellada 600 ml', unitPrice: 2000, boxUnits: 12, icon: '💧', modelUrl: MODELOS_3D.botellaAgua },
  { id: 'prod_arroz_grano', name: 'Arroz', unitPrice: 3500, boxUnits: 12, icon: '🌾', modelUrl: MODELOS_3D.arroz },
  { id: 'prod_arveja', name: 'Arveja', unitPrice: 2500, boxUnits: 12, icon: '🟢', modelUrl: MODELOS_3D.arveja },
  { id: 'prod_atun', name: 'Atún', unitPrice: 4500, boxUnits: 12, icon: '🐟', modelUrl: MODELOS_3D.atun },
  { id: 'prod_avena', name: 'Avena', unitPrice: 3000, boxUnits: 12, icon: '🌾', modelUrl: MODELOS_3D.avena },
  { id: 'prod_frijol', name: 'Fríjol', unitPrice: 3500, boxUnits: 12, icon: '🫘', modelUrl: MODELOS_3D.frijol },
  { id: 'prod_frijol_enlatado', name: 'Fríjol enlatado', unitPrice: 4000, boxUnits: 12, icon: '🥫', modelUrl: MODELOS_3D.frijolEnlatado },
  { id: 'prod_fruta_enlata', name: 'Fruta enlatada', unitPrice: 3800, boxUnits: 12, icon: '🥫', modelUrl: MODELOS_3D.frutaEnlatada },
  { id: 'prod_garbanzo', name: 'Garbanzo', unitPrice: 3200, boxUnits: 12, icon: '🫘', modelUrl: MODELOS_3D.garbanzo },
  { id: 'prod_granada_madura', name: 'Granada madura', unitPrice: 2500, boxUnits: 8, icon: '🍎', modelUrl: MODELOS_3D.granadaMadura },
  { id: 'prod_granada_verde', name: 'Granada verde', unitPrice: 2200, boxUnits: 8, icon: '🍏', modelUrl: MODELOS_3D.granadaVerde },
  { id: 'prod_jabon_polvo_1', name: 'Jabón en polvo 1', unitPrice: 6500, boxUnits: 6, icon: '🧼', modelUrl: MODELOS_3D.jabonPolvo1 },
  { id: 'prod_jabon_polvo_2', name: 'Jabón en polvo 2', unitPrice: 7000, boxUnits: 6, icon: '🧼', modelUrl: MODELOS_3D.jabonPolvo2 },
  { id: 'prod_jabon_polvo_3', name: 'Jabón en polvo 3', unitPrice: 7500, boxUnits: 6, icon: '🧼', modelUrl: MODELOS_3D.jabonPolvo3 },
  { id: 'prod_lentejas', name: 'Lentejas', unitPrice: 3200, boxUnits: 12, icon: '🫘', modelUrl: MODELOS_3D.lentejas },
  { id: 'prod_mandarina_madura', name: 'Mandarina madura', unitPrice: 1800, boxUnits: 8, icon: '🍊', modelUrl: MODELOS_3D.mandarinaMadura },
  { id: 'prod_mandarina_verde', name: 'Mandarina verde', unitPrice: 1600, boxUnits: 8, icon: '🍊', modelUrl: MODELOS_3D.mandarinaVerde },
  { id: 'prod_mango_maduro', name: 'Mango maduro', unitPrice: 2200, boxUnits: 8, icon: '🥭', modelUrl: MODELOS_3D.mangoMaduro },
  { id: 'prod_mango_verde', name: 'Mango verde', unitPrice: 1800, boxUnits: 8, icon: '🥭', modelUrl: MODELOS_3D.mangoVerde },
  { id: 'prod_naranja_madura', name: 'Naranja madura', unitPrice: 1700, boxUnits: 8, icon: '🍊', modelUrl: MODELOS_3D.naranjaMadura },
  { id: 'prod_naranja_verde', name: 'Naranja verde', unitPrice: 1500, boxUnits: 8, icon: '🍊', modelUrl: MODELOS_3D.naranjaVerde },
  { id: 'prod_platano_maduro', name: 'Plátano maduro', unitPrice: 1500, boxUnits: 8, icon: '🍌', modelUrl: MODELOS_3D.platanoMaduro },
  { id: 'prod_platano_verde', name: 'Plátano verde', unitPrice: 1400, boxUnits: 8, icon: '🍌', modelUrl: MODELOS_3D.platanoVerde },
  { id: 'prod_salchichas_lata', name: 'Salchichas en lata', unitPrice: 4000, boxUnits: 12, icon: '🥫', modelUrl: MODELOS_3D.salchichas },
  { id: 'prod_sardinas', name: 'Sardinas', unitPrice: 4000, boxUnits: 12, icon: '🐟', modelUrl: MODELOS_3D.sardinas },
  { id: 'prod_uvas_maduras', name: 'Uvas maduras', unitPrice: 3500, boxUnits: 8, icon: '🍇', modelUrl: MODELOS_3D.uvasMaduras },
  { id: 'prod_uvas_verdes', name: 'Uvas verdes', unitPrice: 3200, boxUnits: 8, icon: '🍇', modelUrl: MODELOS_3D.uvasVerdes },
  { id: 'prod_gaseosa_1', name: 'Gaseosa 1', unitPrice: 2500, boxUnits: 12, icon: '🥤', modelUrl: MODELOS_3D.gaseosa1 },
  { id: 'prod_gaseosa_2', name: 'Gaseosa 2', unitPrice: 2800, boxUnits: 12, icon: '🥤', modelUrl: MODELOS_3D.gaseosa2 },
  { id: 'prod_gaseosa_3', name: 'Gaseosa 3', unitPrice: 3000, boxUnits: 12, icon: '🥤', modelUrl: MODELOS_3D.gaseosa3 },
];

export const FURNITURE_CATALOG: FurnitureCatalogEntry[] = [
  { id: 'mueble_caja', name: 'Caja registradora', model: MODELOS_3D.mesaCajaRegistradora, buyPrice: 50000, sellPrice: 40000, icon: '🖥️', canChangeColor: false, halfWidth: 1.2, halfDepth: 0.7 },
  { id: 'mueble_estante_madera', name: 'Estante de madera', model: MODELOS_3D.estanteMadera, buyPrice: 25000, sellPrice: 20000, icon: '🗄️', canChangeColor: false, halfWidth: 0.7, halfDepth: 0.5 },
  { id: 'mueble_estante_doble', name: 'Estante doble de madera', model: MODELOS_3D.estanteDobleMadera, buyPrice: 40000, sellPrice: 32000, icon: '🗄️', canChangeColor: false, halfWidth: 0.9, halfDepth: 0.6 },
  { id: 'mueble_estante_doble_aluminio', name: 'Estante doble de aluminio', model: MODELOS_3D.estanteDobleAluminio, buyPrice: 45000, sellPrice: 36000, icon: '🗄️', canChangeColor: false, halfWidth: 0.9, halfDepth: 0.6 },
  { id: 'mueble_estante', name: 'Estante sencillo de aluminio', model: MODELOS_3D.estanteIndividual, buyPrice: 25000, sellPrice: 20000, icon: '🗄️', canChangeColor: false, halfWidth: 0.6, halfDepth: 0.5 },
  { id: 'mueble_revistero', name: 'Revistero', model: MODELOS_3D.estanteriaRevistas, buyPrice: 22000, sellPrice: 18000, icon: '📚', canChangeColor: false, halfWidth: 0.6, halfDepth: 0.5 },
  { id: 'mueble_caja_leche', name: 'Caja de leche', model: MODELOS_3D.cajaLecheConEtiquetas, buyPrice: 18000, sellPrice: 14000, icon: '🥛', canChangeColor: false, halfWidth: 0.7, halfDepth: 0.7 },
  { id: 'mueble_caja_carton_35', name: 'Caja de cartón pequeña', model: MODELOS_3D.caja35, buyPrice: 5000, sellPrice: 3000, icon: '📦', canChangeColor: false, halfWidth: 0.25, halfDepth: 0.25 },
  { id: 'mueble_caja_carton_50', name: 'Caja de cartón grande', model: MODELOS_3D.caja50, buyPrice: 8000, sellPrice: 5000, icon: '📦', canChangeColor: false, halfWidth: 0.3, halfDepth: 0.3 },
];

const productUrls = Object.fromEntries(
  PRODUCT_CATALOG.map((product) => [product.id, product.modelUrl]),
) as Record<string, string>;

export const PRODUCT_MODEL_URLS = productUrls;

function findProductCatalogEntry(productId: string) {
  const id = productId.trim().toLowerCase();
  return PRODUCT_CATALOG.find((product) =>
    id === product.id || id === product.name.toLowerCase() || id.startsWith(`${product.id} `),
  );
}

export const getProductModelUrl = (productId: string): string | undefined => {
  const id = productId.trim().toLowerCase();
  const directMatch = productUrls[id];
  if (directMatch) return directMatch;

  return findProductCatalogEntry(productId)?.modelUrl;
};

export const getProductMetaverseSize = (productId: string): ProductMetaverseSize => {
  const entry = findProductCatalogEntry(productId);
  const size = entry
    ? PRODUCT_METAVERSE_SIZES[entry.id] ?? DEFAULT_PRODUCT_METAVERSE_SIZE
    : DEFAULT_PRODUCT_METAVERSE_SIZE;
  return { ...size, maxFootprint: Math.max(size.width, size.depth) };
};

export const isFurnitureCatalogId = (catalogId: string) =>
  FURNITURE_CATALOG.some((item) => item.id === catalogId);

export const getFurnitureFootprint = (catalogId: string) =>
  FURNITURE_CATALOG.find((item) => item.id === catalogId);

export const getRotatedFurnitureFootprint = (catalogId: string, rotationY: number) => {
  const footprint = getFurnitureFootprint(catalogId);
  if (!footprint) return undefined;

  const cosine = Math.abs(Math.cos(rotationY));
  const sine = Math.abs(Math.sin(rotationY));
  return {
    halfWidth: cosine * footprint.halfWidth + sine * footprint.halfDepth,
    halfDepth: sine * footprint.halfWidth + cosine * footprint.halfDepth,
  };
};
