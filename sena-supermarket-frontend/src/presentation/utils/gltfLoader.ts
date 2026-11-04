import { useGLTF } from '@react-three/drei';

export const useGLTFModel = (path: string) => useGLTF(path);

export const preloadGLTFModel = (path: string) => useGLTF.preload(path);