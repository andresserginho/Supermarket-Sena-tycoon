// src/application/store/useSimulationStore.ts
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Product } from '../../domain/entities/Product';
import {
  getFurnitureFootprint,
  getRotatedFurnitureFootprint,
  getProductModelUrl,
  getProductMetaverseSize,
  isFurnitureCatalogId,
} from '../data/productModels';
import {
  isFootprintInsideSupermarket,
  SUPERMARKET_BOUNDS,
  SUPERMARKET_FLOOR_Y,
  DELIVERY_ZONE,
} from '../data/supermarketBounds';

export interface SimulationPlayerState {
  level: number;
  health: number;
  hunger: number;
  thirst: number;
  energy: number;
}

export interface DeliveryItem {
  productId: string;
  productName?: string;
  quantity: number;
}

export interface DeliveryBoxType {
  id: string;
  items: DeliveryItem[];
  position: [number, number, number];
  deliveryTimeGameHours?: number;
  isOpened?: boolean;
}

export interface LooseProduct {
  id: string;
  productId: string;
  position: [number, number, number];
  supportY?: number;
  shelfSlot?: ShelfProductPlacement;
}

export interface ShelfProductPlacement {
  shelfUid: string;
  level: number;
  row: number;
  column: number;
  rotationY: number;
}

export interface OwnedFurnitureState {
  uid: string;
  catalogId: string;
  color?: string;
}

export interface PlacedFurnitureState extends OwnedFurnitureState {
  model: string;
  position: [number, number, number];
  rotation: [number, number, number];
}

export interface SimulationState {
  money: number;
  totalSalesCount: number;
  playerState: SimulationPlayerState;
  cart: Product[];
  inventory: Record<string, number>;
  deliveryBoxes: DeliveryBoxType[];
  heldBox: DeliveryBoxType | null;
  heldProduct: { productId: string; quantity: number } | null;
  looseProducts: LooseProduct[];
  furnitureInventory: OwnedFurnitureState[];
  placedFurniture: PlacedFurnitureState[];
  holdingFurniture: (OwnedFurnitureState & { model: string }) | null;
  isHandFull: boolean;
  hasFullSupermarket: boolean;
  pendingDeliveryBatches: number;

  // Acciones
  addToCart: (product: Product) => void;
  addDeliveryBox: (items: DeliveryItem[], position?: [number, number, number]) => boolean;
  addDeliveryBoxes: (items: DeliveryItem[][]) => boolean;
  scheduleDeliveryBoxes: (items: DeliveryItem[][]) => boolean;
  pickUpBox: (box: DeliveryBoxType) => void;
  pickUpProduct: (productId: string) => void;
  dropBox: (dropPosition: [number, number, number]) => void;
  dropProduct: (
    dropPosition: [number, number, number],
    supportY?: number,
    shelfSlot?: ShelfProductPlacement,
  ) => void;
  pickUpLooseProduct: (product: LooseProduct) => void;
  updateDeliveryBoxItems: (boxId: string, items: DeliveryItem[]) => void;
  removeDeliveryBox: (boxId: string) => void;
  clearAllBoxes: () => void;
  setFurnitureInventory: (items: OwnedFurnitureState[]) => void;
  setPlacedFurniture: (items: PlacedFurnitureState[]) => void;
  purchaseFullSupermarket: () => boolean;
}

export const FULL_SUPERMARKET_PRICE = 1_000_000;
const MAX_TOTAL_DELIVERY_BOXES = 18; // Matriz 3 columnas x 2 filas x 3 pisos
const BOX_WIDTH = 0.46;
const BOX_HALF_EXTENT = BOX_WIDTH / 2;
const MAX_ITEMS_PER_DELIVERY_BOX = 9;
function getBaseDeliveryPosition(): [number, number, number] {
  return [
    DELIVERY_ZONE.centerX,
    SUPERMARKET_FLOOR_Y,
    DELIVERY_ZONE.centerZ,
  ];
}

function isDeliveryEntrancePosition(position: [number, number, number], halfExtent: number) {
  const x = position[0];
  const z = position[2];
  return (
    x - halfExtent >= SUPERMARKET_BOUNDS.minX &&
    x + halfExtent <= SUPERMARKET_BOUNDS.maxX &&
    z - halfExtent >= DELIVERY_ZONE.minZ &&
    z + halfExtent <= DELIVERY_ZONE.maxZ
  );
}

function isOccupied(position: [number, number, number], boxes: DeliveryBoxType[], products: LooseProduct[]) {
  return boxes.some((box) =>
    Math.abs(box.position[0] - position[0]) < 0.48 && Math.abs(box.position[2] - position[2]) < 0.48 &&
    Math.abs(box.position[1] - position[1]) < 0.34
  ) || products.some((product) =>
    Math.abs(product.position[0] - position[0]) < 0.18 &&
    Math.abs(product.position[1] - position[1]) < 0.18 &&
    Math.abs(product.position[2] - position[2]) < 0.18
  );
}

function findFreeDeliveryPosition(boxes: DeliveryBoxType[], products: LooseProduct[]) {
  const basePosition = getBaseDeliveryPosition();
  for (let level = 0; level < 3; level++) {
    for (let row = 0; row < 2; row++) {
      for (let column = 0; column < 3; column++) {
        const position: [number, number, number] = [
          basePosition[0] + (column - 1) * 0.55,
          SUPERMARKET_FLOOR_Y + level * 0.34,
          basePosition[2] + (row - 0.5) * 0.55,
        ];
        if (
          isDeliveryEntrancePosition(position, BOX_HALF_EXTENT) &&
          !isOccupied(position, boxes, products)
        ) {
          return position;
        }
      }
    }
  }
  return null;
}

function findFreeDropPosition(
  position: [number, number, number],
  boxes: DeliveryBoxType[],
  products: LooseProduct[],
  halfExtent: number,
) {
  const candidates: [number, number, number][] = [
    position,
    [position[0] + 0.35, position[1], position[2]],
    [position[0] - 0.35, position[1], position[2]],
    [position[0], position[1], position[2] + 0.35],
    [position[0], position[1], position[2] - 0.35],
  ];
  return candidates.find((candidate) =>
    isFootprintInsideSupermarket(candidate[0], candidate[2], halfExtent, halfExtent) &&
    !isOccupied(candidate, boxes, products),
  ) ?? null;
}

function findFreeEntrancePosition(
  boxes: DeliveryBoxType[],
  products: LooseProduct[],
  _halfExtent: number,
) {
  return findFreeDeliveryPosition(boxes, products);
}

function isValidDeliveryItems(items: DeliveryItem[]) {
  const totalQuantity = items.reduce((total, item) => total + item.quantity, 0);
  return items.length > 0 &&
    totalQuantity <= MAX_ITEMS_PER_DELIVERY_BOX &&
    items.every((item) =>
      Number.isInteger(item.quantity) && item.quantity > 0 && Boolean(getProductModelUrl(item.productId)),
    );
}

function splitDeliveryItems(items: DeliveryItem[]) {
  const batches: DeliveryItem[][] = [];
  let batch: DeliveryItem[] = [];
  let count = 0;

  for (const item of items) {
    let remaining = item.quantity;
    while (remaining > 0) {
      const quantity = Math.min(remaining, MAX_ITEMS_PER_DELIVERY_BOX - count);
      batch.push({ ...item, quantity });
      remaining -= quantity;
      count += quantity;
      if (count === MAX_ITEMS_PER_DELIVERY_BOX) {
        batches.push(batch);
        batch = [];
        count = 0;
      }
    }
  }
  if (batch.length > 0) batches.push(batch);
  return batches;
}

function isValidPlacedFurniture(item: PlacedFurnitureState) {
  const footprint = getRotatedFurnitureFootprint(item.catalogId, item.rotation[1]);
  if (!footprint) return false;
  return isFootprintInsideSupermarket(
    item.position[0],
    item.position[2],
    footprint.halfWidth,
    footprint.halfDepth,
  );
}

export const useSimulationStore = create<SimulationState>()(
  persist(
    (set, get) => ({
      money: 50000,
      totalSalesCount: 0,
      playerState: {
        level: 1,
        health: 100,
        hunger: 100,
        thirst: 100,
        energy: 100,
      },
      cart: [],
      inventory: {},
      deliveryBoxes: [],
      heldBox: null,
      heldProduct: null,
      looseProducts: [],
      furnitureInventory: [],
      placedFurniture: [],
      holdingFurniture: null,
      isHandFull: false,
      hasFullSupermarket: false,
      pendingDeliveryBatches: 0,

      addToCart: (product: Product) => {
        set((state) => ({ cart: [...state.cart, product] }));
      },

      addDeliveryBox: (items: DeliveryItem[], position?: [number, number, number]) => {
        const state = get();
        const currentBoxes = state.deliveryBoxes || [];
        if (
          currentBoxes.length + Number(Boolean(state.heldBox)) >= MAX_TOTAL_DELIVERY_BOXES ||
          !isValidDeliveryItems(items)
        ) return false;

        const spawnPosition = position ?? findFreeDeliveryPosition(currentBoxes, state.looseProducts);
        if (
          !spawnPosition ||
          !isFootprintInsideSupermarket(spawnPosition[0], spawnPosition[2], BOX_HALF_EXTENT, BOX_HALF_EXTENT) ||
          isOccupied(spawnPosition, currentBoxes, state.looseProducts)
        ) return false;

        const newBox: DeliveryBoxType = {
          id: `box_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          items: items.map((item) => ({ ...item })),
          position: [...spawnPosition],
          isOpened: false,
        };
        set({ deliveryBoxes: [...currentBoxes, newBox] });
        return true;
      },

      addDeliveryBoxes: (items: DeliveryItem[][]) => {
        const state = get();
        const currentBoxes = state.deliveryBoxes || [];
        if (
          items.length === 0 ||
          currentBoxes.length + Number(Boolean(state.heldBox)) + items.length > MAX_TOTAL_DELIVERY_BOXES ||
          items.some((batch) => !isValidDeliveryItems(batch))
        ) return false;

        const plannedBoxes = [...currentBoxes];
        const newBoxes: DeliveryBoxType[] = [];
        for (const batch of items) {
          const position = findFreeDeliveryPosition(plannedBoxes, state.looseProducts);
          if (!position) return false;
          const box: DeliveryBoxType = {
            id: `box_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            items: batch.map((item) => ({ ...item })),
            position,
            isOpened: false,
          };
          plannedBoxes.push(box);
          newBoxes.push(box);
        }

        set({ deliveryBoxes: plannedBoxes });
        return true;
      },

      scheduleDeliveryBoxes: (items: DeliveryItem[][]) => {
        const state = get();
        if (
          items.length === 0 ||
          items.some((batch) => !isValidDeliveryItems(batch)) ||
          state.deliveryBoxes.length + Number(Boolean(state.heldBox)) +
            state.pendingDeliveryBatches + items.length > MAX_TOTAL_DELIVERY_BOXES
        ) return false;

        set({ pendingDeliveryBatches: state.pendingDeliveryBatches + items.length });
        window.setTimeout(() => {
          const scheduled = get();
          const created = get().addDeliveryBoxes(items);
          set({
            pendingDeliveryBatches: Math.max(0, get().pendingDeliveryBatches - items.length),
          });
          if (!created) {
            console.warn('No se pudieron crear las cajas programadas por falta de espacio.', {
              pendingAtStart: scheduled.pendingDeliveryBatches,
            });
          }
        }, 30_000);
        return true;
      },

      pickUpBox: (boxToPick: DeliveryBoxType) => {
        const { isHandFull, deliveryBoxes } = get();
        if (isHandFull) return;

        const hasBoxAbove = deliveryBoxes.some((box) => {
          const sameColumn = Math.abs(box.position[0] - boxToPick.position[0]) < 0.46;
          const sameRow = Math.abs(box.position[2] - boxToPick.position[2]) < 0.46;
          return box.id !== boxToPick.id && sameColumn && sameRow && box.position[1] > boxToPick.position[1] + 0.1;
        });
        if (hasBoxAbove) return;

        set({
          heldBox: { ...boxToPick, isOpened: false },
          heldProduct: null,
          isHandFull: true,
          deliveryBoxes: (deliveryBoxes || []).filter((b) => b.id !== boxToPick.id),
        });
      },

      pickUpProduct: (productId: string) => {
        const { isHandFull } = get();
        if (isHandFull) return;

        set({
          heldBox: null,
          heldProduct: { productId, quantity: 1 },
          isHandFull: true,
        });
      },

      dropBox: (_dropPosition: [number, number, number]) => {
        const { heldBox, deliveryBoxes } = get();
        if (!heldBox) return;

        const landingPosition = findFreeEntrancePosition(
          deliveryBoxes,
          get().looseProducts,
          BOX_HALF_EXTENT,
        );
        if (!landingPosition) return;

        const droppedBox: DeliveryBoxType = {
          ...heldBox,
          position: landingPosition,
          isOpened: false,
        };

        set({
          heldBox: null,
          isHandFull: false,
          deliveryBoxes: [...(deliveryBoxes || []), droppedBox],
        });
      },

      dropProduct: (
        dropPosition: [number, number, number],
        supportY?: number,
        shelfSlot?: ShelfProductPlacement,
      ) => {
        const { heldProduct, deliveryBoxes, looseProducts } = get();
        if (!heldProduct) return;
        const productHeight = getProductMetaverseSize(heldProduct.productId).height;

        if (shelfSlot && looseProducts.some((product) =>
          product.shelfSlot?.shelfUid === shelfSlot.shelfUid &&
          product.shelfSlot.level === shelfSlot.level &&
          product.shelfSlot.row === shelfSlot.row &&
          product.shelfSlot.column === shelfSlot.column,
        )) return;

        const landingPosition = shelfSlot
          ? dropPosition
          : findFreeDropPosition(
              [
                dropPosition[0],
                Math.max(SUPERMARKET_FLOOR_Y + productHeight / 2, dropPosition[1]),
                dropPosition[2],
              ],
              deliveryBoxes,
              looseProducts,
              0.12,
            );
        if (!landingPosition) return;

        set({
          heldProduct: null,
          isHandFull: false,
          looseProducts: [
            ...get().looseProducts,
            {
              id: `loose_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              productId: heldProduct.productId,
              position: landingPosition,
              supportY,
              shelfSlot,
            },
          ],
        });
      },

      pickUpLooseProduct: (product: LooseProduct) => {
        const { isHandFull } = get();
        if (isHandFull) return;

        set((state) => ({
          heldBox: null,
          heldProduct: { productId: product.productId, quantity: 1 },
          isHandFull: true,
          looseProducts: state.looseProducts.filter((item) => item.id !== product.id),
        }));
      },

      updateDeliveryBoxItems: (boxId: string, items: DeliveryItem[]) => {
        set((state) => ({
          deliveryBoxes: (state.deliveryBoxes || []).map((box) =>
            box.id === boxId ? { ...box, items: items.map((item) => ({ ...item })) } : box,
          ),
        }));
      },

      removeDeliveryBox: (boxId: string) => {
        set((state) => ({
          deliveryBoxes: (state.deliveryBoxes || []).filter((b) => b.id !== boxId),
        }));
      },

      clearAllBoxes: () => {
        set({
          deliveryBoxes: [],
          heldBox: null,
          heldProduct: null,
          looseProducts: [],
          isHandFull: false,
          pendingDeliveryBatches: 0,
        });
      },

      setFurnitureInventory: (items) => set({ furnitureInventory: items }),
      setPlacedFurniture: (items) => set({ placedFurniture: items.filter(isValidPlacedFurniture) }),
      purchaseFullSupermarket: () => {
        const state = get();
        if (state.hasFullSupermarket || state.money < FULL_SUPERMARKET_PRICE) return false;
        set({
          money: state.money - FULL_SUPERMARKET_PRICE,
          hasFullSupermarket: true,
        });
        return true;
      },
    }),
    {
      name: 'simulation-store-storage',
      partialize: (state) => ({
        money: state.money,
        totalSalesCount: state.totalSalesCount,
        playerState: state.playerState,
        cart: state.cart,
        inventory: state.inventory,
        deliveryBoxes: state.deliveryBoxes,
        looseProducts: state.looseProducts,
        furnitureInventory: state.furnitureInventory,
        placedFurniture: state.placedFurniture,
        hasFullSupermarket: state.hasFullSupermarket,
      }),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState ?? {}) as Partial<SimulationState>;
        const inventory = Object.fromEntries(
          Object.entries(persisted.inventory ?? {}).filter(([productId, quantity]) =>
            Boolean(getProductModelUrl(productId)) && quantity > 0,
          ),
        );
        const cart = (persisted.cart ?? []).filter((product) =>
          getProductModelUrl(`${product.id} ${product.name}`),
        );
        const safeBoxes: DeliveryBoxType[] = [];
        for (const box of persisted.deliveryBoxes ?? []) {
          const items = (box.items ?? []).filter((item) => getProductModelUrl(item.productId));
          if (!items.length) continue;

          const savedPosition = box.position;
          const canKeepPosition =
            isDeliveryEntrancePosition(savedPosition, BOX_HALF_EXTENT) &&
            !isOccupied(savedPosition, safeBoxes, []);
          const itemBatches = splitDeliveryItems(items);
          itemBatches.forEach((batch, index) => {
            const position = index === 0 && canKeepPosition
              ? savedPosition
              : findFreeDeliveryPosition(safeBoxes, []);
            if (position) {
              safeBoxes.push({
                ...box,
                id: index === 0 ? box.id : `${box.id}_slot_${index}`,
                items: batch,
                position: [...position],
                isOpened: false,
              });
            }
          });
        }
        const looseProducts = (persisted.looseProducts ?? []).filter((product) =>
          getProductModelUrl(product.productId) &&
          isFootprintInsideSupermarket(product.position[0], product.position[2], 0.12, 0.12),
        );
        const furnitureInventory = (persisted.furnitureInventory ?? []).filter((item) =>
          isFurnitureCatalogId(item.catalogId) &&
          item.catalogId !== 'mueble_caja_frutas' &&
          item.catalogId !== 'mueble_caja_frutas_divisiones',
        );
        const placedFurniture = (persisted.placedFurniture ?? []).flatMap((item) => {
          if (
            item.catalogId === 'mueble_caja_frutas' ||
            item.catalogId === 'mueble_caja_frutas_divisiones'
          ) return [];
          const furniture = getFurnitureFootprint(item.catalogId);
          if (!furniture || !isValidPlacedFurniture(item)) return [];
          return [{ ...item, model: furniture.model }];
        });

        return {
          ...currentState,
          ...persisted,
          cart,
          inventory,
          deliveryBoxes: safeBoxes,
          looseProducts,
          furnitureInventory,
          placedFurniture,
          hasFullSupermarket: persisted.hasFullSupermarket === true,
        };
      },
    }
  )
);