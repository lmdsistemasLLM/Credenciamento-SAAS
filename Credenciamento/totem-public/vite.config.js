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
      createStartupLoggerPlugin('Totem', 5175)
    ],
    server: createNetworkServerConfig(5175, apiTarget)
  }
})
