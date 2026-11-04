// src/application/data/modelosUrls.ts
const modelUrl = (fileName: string) => `${import.meta.env.BASE_URL}models/${encodeURIComponent(fileName)}`;

export const MODELOS_3D = {
  carro2021: modelUrl('2023_carro2.glb'),
  carro2023: modelUrl('2023_carro2.glb'),
  carro2025: modelUrl('2025_carro3.glb'),
  edificio1: modelUrl('edificio_1.glb'),
  edificio3: modelUrl('edificio_3.glb'),
  edificiosAbandonados: modelUrl('edificios_abandonados.glb'),
  entradasuper: modelUrl('entradasuper.glb'),
  estanteDoble: modelUrl('estante doble.glb'),
  estanteIndividual: modelUrl('estante individual.glb'),
  estanteriaRevistas: modelUrl('estanteria revistas.glb'),
  estructuraFrutero: modelUrl('estructura frutero.glb'),
  mesaCajaRegistradora: modelUrl('mesa caja registradora.glb'),
  pisoMETA: modelUrl('PisoMETA.glb'),
  smartphone: modelUrl('smartphone.glb'),
  supermercado: modelUrl('SUPERMERCADO.glb'),
  tienda3: modelUrl('tienda_3.glb'),
  tiendaAdxo: modelUrl('Tienda_Adxo.glb'),
  wallBack14m: modelUrl('wall_back_14m.glb'),
  wallSide10mA: modelUrl('wall_side_10mA.glb'),
};