// src/presentation/components/DayNightCycle.tsx
import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { calculateGameTime } from '../hooks/useGameTime';

export const DayNightCycle: React.FC = () => {
  const ambientLightRef = useRef<THREE.AmbientLight>(null);
  const hemisphereLightRef = useRef<THREE.HemisphereLight>(null);

  const daySkyColor = new THREE.Color('#38bdf8');   
  const duskSkyColor = new THREE.Color('#f97316');  
  const nightSkyColor = new THREE.Color('#0b0f19'); 

  useFrame(({ scene }) => {
    const elapsedSeconds = performance.now() / 1000;
    const { cycleProgress } = calculateGameTime(elapsedSeconds);

    const normalizedSunY = Math.sin(cycleProgress * Math.PI * 2);
    let currentSkyColor = new THREE.Color();
    let targetAmbientIntensity = 0.42;
    let targetHemisphereIntensity = 1.2;

    if (normalizedSunY > 0.15) {
      currentSkyColor.copy(daySkyColor);
      targetAmbientIntensity = 0.42;
      targetHemisphereIntensity = 1.2;
    } else if (normalizedSunY <= 0.15 && normalizedSunY >= -0.2) {
      const factor = (normalizedSunY + 0.2) / 0.35;
      currentSkyColor.lerpColors(duskSkyColor, daySkyColor, factor);
      targetAmbientIntensity = THREE.MathUtils.lerp(0.22, 0.42, factor);
      targetHemisphereIntensity = THREE.MathUtils.lerp(0.45, 1.2, factor);
    } else {
      currentSkyColor.copy(nightSkyColor);
      targetAmbientIntensity = 0.22;
      targetHemisphereIntensity = 0.45;
    }

    scene.background = currentSkyColor;

    if (ambientLightRef.current) {
      ambientLightRef.current.intensity = THREE.MathUtils.lerp(
        ambientLightRef.current.intensity,
        targetAmbientIntensity,
        0.05
      );
    }

    if (hemisphereLightRef.current) {
      hemisphereLightRef.current.intensity = THREE.MathUtils.lerp(
        hemisphereLightRef.current.intensity,
        targetHemisphereIntensity,
        0.05,
      );
    }
  });

  return (
    <>
      <ambientLight ref={ambientLightRef} intensity={0.42} />
      <hemisphereLight
        ref={hemisphereLightRef}
        color="#dcecff"
        groundColor="#6b5543"
        intensity={1.2}
      />
    </>
  );
};