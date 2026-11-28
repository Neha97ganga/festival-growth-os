import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'
import { providerStatus } from './ai/analyst.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envFile = path.join(root, '.env')
if (fs.existsSync(envFile)) process.loadEnvFile(envFile)

const port = Number(process.env.PORT) || 5000
const app = createApp({ staticDir: path.join(root, 'dist') })

app.listen(port, () => {
  const ai = providerStatus()
  console.log(`Growth OS running on port ${port}`)
  console.log(ai.provider === 'none' ? 'AI: rule-based fallback (no API key)' : `AI: ${ai.provider} (${ai.model})`)
})
