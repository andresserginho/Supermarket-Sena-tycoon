import type { IncomingMessage, ServerResponse } from 'node:http'
import process from 'node:process'
import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { isAllowedModelFile } from './shared/modelFiles.ts'
import { pipePrivateModel } from './shared/huggingfaceModelProxy.ts'

function readModelFileName(requestUrl: string | undefined): string | null {
  const pathname = (requestUrl ?? '').split('?')[0] ?? ''
  const rawName = pathname.replace(/^\/api\/models\//, '').replace(/^\//, '')
  if (!rawName) return null
  try {
    return decodeURIComponent(rawName)
  } catch {
    return null
  }
}

function huggingFaceModelProxy(token: string): Plugin {
  const handle: Connect.NextHandleFunction = async (req, res) => {
    const response = res as ServerResponse
    const request = req as IncomingMessage
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.setHeader('Allow', 'GET, HEAD')
      response.statusCode = 405
      response.end('Method not allowed')
      return
    }

    const fileName = readModelFileName(request.url)
    if (!fileName || fileName.includes('/') || fileName.includes('\\') || !isAllowedModelFile(fileName)) {
      response.statusCode = 404
      response.end('Model not found')
      return
    }

    if (!token) {
      console.error('HF_TOKEN is not configured. Add it to .env.local for local model loading.')
      response.statusCode = 503
      response.end('Model service is not configured')
      return
    }

    try {
      await pipePrivateModel(fileName, request.method, request.headers.range, token, response)
    } catch (error) {
      console.error(`Model proxy request failed for ${fileName}.`, error)
      if (!response.headersSent && !response.writableEnded) {
        response.statusCode = 502
        response.end('Unable to load model')
      }
    }
  }

  return {
    name: 'hf-model-proxy',
    configureServer(server) {
      server.middlewares.use('/api/models', handle)
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/models', handle)
    },
  }
}

export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, process.cwd(), '')
  const hfToken = (process.env.HF_TOKEN || fileEnv.HF_TOKEN || '').trim()

  return {
    envPrefix: 'VITE_',
    plugins: [react(), huggingFaceModelProxy(hfToken)],
    resolve: {
      dedupe: ['three'],
    },
    server: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,
    },
    preview: {
      host: '0.0.0.0',
      port: 4173,
      strictPort: true,
    },
  }
})
