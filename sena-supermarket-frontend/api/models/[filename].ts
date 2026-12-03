import type { IncomingMessage, ServerResponse } from 'node:http';
import { isAllowedModelFile } from '../../shared/modelFiles.js';
import { pipePrivateModel } from '../../shared/huggingfaceModelProxy.js';

interface ApiRequest extends IncomingMessage {
  query: { filename?: string | string[] };
}

export default async function handler(req: ApiRequest, res: ServerResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.statusCode = 405;
    res.end('Method not allowed');
    return;
  }

  const rawFilename = req.query.filename;
  const fileName = Array.isArray(rawFilename) ? rawFilename[0] : rawFilename;

  if (!fileName || fileName.includes('/') || fileName.includes('\\') || !isAllowedModelFile(fileName)) {
    res.statusCode = 404;
    res.end('Model not found');
    return;
  }

  const token = process.env.HF_TOKEN?.trim();
  if (!token) {
    console.error('HF_TOKEN is not configured for the model proxy.');
    res.statusCode = 503;
    res.end('Model service is not configured');
    return;
  }

  try {
    await pipePrivateModel(fileName, req.method, req.headers.range, token, res);
  } catch (error) {
    console.error(`Model proxy request failed for ${fileName}.`, error);
    if (!res.headersSent && !res.writableEnded) {
      res.statusCode = 502;
      res.end('Unable to load model');
    }
  }
}
