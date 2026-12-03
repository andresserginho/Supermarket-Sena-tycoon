// src/presentation/components/ShelfProduct.tsx
import React, { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Product } from '../../domain/entities/Product';
import { ProductInteractable } from '../../domain/entities/ProductInteractable';
import { useRegisterInteractable } from '../hooks/useRegisterInteractable';
import { useSimulationStore } from '../../application/store/useSimulationStore';
import { ProductModel } from './ProductModel';
import {
  getProductMetaverseSize,
  getProductModelUrl,
} from '../../application/data/productModels';

interface ShelfProductProps {
  product: Product;
  position: [number, number, number];
}

export const ShelfProduct: React.FC<ShelfProductProps> = ({ product, position }) => {
  const meshRef = useRef<THREE.Group>(null);
  const [pickedUp, setPickedUp] = useState(false);
  const addToCart = useSimulationStore((s) => s.addToCart);

  const interactable = useMemo(
    () =>
      new ProductInteractable(product, (p) => {
        addToCart(p);
        setPickedUp(true);
      }),
    [product, addToCart]
  );
  const productSize = getProductMetaverseSize(`${product.id} ${product.name}`);

  useRegisterInteractable(meshRef, interactable, `Recoger ${product.name}`);

  if (pickedUp || !getProductModelUrl(`${product.id} ${product.name}`)) return null;

  return (
    <group
      ref={meshRef}
      position={position}
      onClick={(event) => {
        event.stopPropagation();
        interactable.interact({});
      }}
    >
      <ProductModel
        productId={`${product.id} ${product.name}`}
        height={productSize.height}
        maxFootprint={productSize.maxFootprint}
      />
    </group>
  );
};