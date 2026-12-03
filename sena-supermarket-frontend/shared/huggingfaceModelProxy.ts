import type { ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const HF_DATASET_RESOLVE_URL =
  'https://huggingface.co/datasets/Andrezinh007/modelos-supermercado-vr/resolve/main/';

interface GlbJson {
  meshes?: Array<{
    primitives?: Array<{
      attributes?: Record<string, number>;
    }>;
  }>;
  nodes?: Array<{
    mesh?: number;
    skin?: number;
  }>;
}

function removeUnweightedSkinAttributes(glb: Buffer): Buffer {
  if (glb.readUInt32LE(0) !== 0x46546c67 || glb.readUInt32LE(4) !== 2) {
    throw new Error('mujer_joven.glb is not a valid GLB 2.0 file.');
  }

  const declaredLength = glb.readUInt32LE(8);
  const jsonLength = glb.readUInt32LE(12);
  const jsonType = glb.readUInt32LE(16);
  const jsonEnd = 20 + jsonLength;
  if (
    declaredLength !== glb.byteLength ||
    jsonType !== 0x4e4f534a ||
    jsonEnd > glb.byteLength
  ) {
    throw new Error('mujer_joven.glb has an invalid GLB JSON chunk.');
  }

  const document = JSON.parse(glb.toString('utf8', 20, jsonEnd).trim()) as GlbJson;
  const meshesWithoutWeights = new Set<number>();

  document.meshes?.forEach((mesh, meshIndex) => {
    mesh.primitives?.forEach((primitive) => {
      const attributes = primitive.attributes;
      if (!attributes) return;

      for (const attributeName of Object.keys(attributes)) {
        if (!attributeName.startsWith('JOINTS_')) continue;
        const weightAttribute = `WEIGHTS_${attributeName.slice('JOINTS_'.length)}`;
        if (attributes[weightAttribute] !== undefined) continue;

        delete attributes[attributeName];
        meshesWithoutWeights.add(meshIndex);
      }
    });
  });

  if (meshesWithoutWeights.size === 0) return glb;

  // This export has unweighted eyelashes marked as skinned; keep them static.
  document.nodes?.forEach((node) => {
    if (node.mesh !== undefined && meshesWithoutWeights.has(node.mesh)) {
      delete node.skin;
    }
  });

  const json = Buffer.from(JSON.stringify(document), 'utf8');
  const paddedJsonLength = (json.byteLength + 3) & ~3;
  const remainingChunks = glb.subarray(jsonEnd);
  const output = Buffer.alloc(20 + paddedJsonLength + remainingChunks.byteLength);

  glb.copy(output, 0, 0, 12);
  output.writeUInt32LE(output.byteLength, 8);
  output.writeUInt32LE(paddedJsonLength, 12);
  output.writeUInt32LE(0x4e4f534a, 16);
  json.copy(output, 20);
  output.fill(0x20, 20 + json.byteLength, 20 + paddedJsonLength);
  remainingChunks.copy(output, 20 + paddedJsonLength);

  return output;
}

export async function pipePrivateModel(
  fileName: string,
  method: string,
  rangeHeader: string | string[] | undefined,
  token: string,
  res: ServerResponse,
): Promise<void> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  const range = Array.isArray(rangeHeader) ? rangeHeader[0] : rangeHeader;
  const needsSkinningFix = fileName === 'mujer_joven.glb';
  if (range && !needsSkinningFix) headers.Range = range;

  const upstream = await fetch(`${HF_DATASET_RESOLVE_URL}${encodeURIComponent(fileName)}`, {
    method,
    headers,
    redirect: 'follow',
  });

  if (!upstream.ok && upstream.status !== 206) {
    console.error(`Hugging Face model request failed: ${fileName} (${upstream.status}).`);
    res.statusCode = upstream.status === 401 || upstream.status === 403 ? 502 : upstream.status;
    res.end('Unable to load model');
    return;
  }

  const body = upstream.body;
  if (method === 'GET' && !body) {
    console.error(`Hugging Face returned an empty model response: ${fileName}.`);
    res.statusCode = 502;
    res.end('Unable to load model');
    return;
  }

  res.statusCode = upstream.status;
  res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'model/gltf-binary');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader('Accept-Ranges', 'bytes');

  const contentLength = upstream.headers.get('content-length');
  const contentRange = upstream.headers.get('content-range');
  if (contentLength) res.setHeader('Content-Length', contentLength);
  if (contentRange) res.setHeader('Content-Range', contentRange);

  if (method === 'HEAD' || !body) {
    res.end();
    return;
  }

  if (needsSkinningFix) {
    const fixedModel = removeUnweightedSkinAttributes(Buffer.from(await upstream.arrayBuffer()));
    res.setHeader('Content-Length', fixedModel.byteLength);
    res.end(fixedModel);
    return;
  }

  await pipeline(Readable.from(body as AsyncIterable<Uint8Array>), res);
}
