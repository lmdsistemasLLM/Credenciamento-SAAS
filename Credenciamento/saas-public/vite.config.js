import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import {
  createNetworkServerConfig,
  createStartupLoggerPlugin,
  resolveApiTarget
} from '../scripts/vite.network.mjs'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = resolveApiTarget(env)

  return {
    plugins: [
      react(),
      createStartupLoggerPlugin('Public', 5174)
    ],
    // Arquivos em ../shared usam o React deste app
    resolve: { dedupe: ['react', 'react-dom'] },
    server: createNetworkServerConfig(5174, apiTarget)
  }
})
