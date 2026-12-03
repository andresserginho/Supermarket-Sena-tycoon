import { useEffect } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

const MAX_TEXTURE_DIMENSION = 2048;
const resizedTextures = new WeakSet<THREE.Texture>();

function limitSceneTextureResolution(scene: THREE.Object3D) {
  scene.traverse((object) => {
    if (!(object as THREE.Mesh).isMesh) return;
    const mesh = object as THREE.Mesh;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((material) => {
      Object.values(material).forEach((value) => {
        if (!(value instanceof THREE.Texture) || resizedTextures.has(value)) return;
        resizedTextures.add(value);

        const image = value.image as CanvasImageSource & { width?: number; height?: number };
        const width = image.width ?? 0;
        const height = image.height ?? 0;
        const largestDimension = Math.max(width, height);
        if (!width || !height || largestDimension <= MAX_TEXTURE_DIMENSION) return;

        const scale = MAX_TEXTURE_DIMENSION / largestDimension;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const context = canvas.getContext('2d');
        if (!context) {
          console.error(`No se pudo reducir la textura ${value.name || '(sin nombre)'}.`);
          return;
        }

        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        value.image = canvas;
        value.needsUpdate = true;
      });
    });
  });
}

export const useGLTFModel = (path: string) => {
  const gltf = useGLTF(path);
  useEffect(() => {
    gltf.scene.traverse((object) => {
      if ((object as THREE.Mesh).isMesh) {
        (object as THREE.Mesh).frustumCulled = true;
      }
    });
    limitSceneTextureResolution(gltf.scene);
  }, [gltf.scene]);
  return gltf;
};

export const preloadGLTFModel = (path: string) => useGLTF.preload(path);

export const clearGLTFModel = (path: string, scene: THREE.Object3D) => {
  const textures = new Set<THREE.Texture>();
  scene.traverse((object) => {
    if (!(object as THREE.Mesh).isMesh) return;
    const mesh = object as THREE.Mesh;
    mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((material) => {
      Object.values(material).forEach((value) => {
        if (value instanceof THREE.Texture) textures.add(value);
      });
      material.dispose();
    });
  });
  textures.forEach((texture) => texture.dispose());
  useGLTF.clear(path);
};