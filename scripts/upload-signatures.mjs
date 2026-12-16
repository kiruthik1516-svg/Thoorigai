// Saves signature images to the signatories table, replacing any with the same id.
//
//   node --env-file=.env.local scripts/upload-signatures.mjs <folder>
//
// The folder holds manifest.json and the PNG files it names:
//   [{ "id": "asha", "name": "Asha K", "document": "invoice", "position": 1, "file": "asha.png" }]
// "document" is "invoice" or "certificate". Keep the folder outside the repository.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'

const folder = process.argv[2]
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env
if (!folder || !url || !key) {
  console.error('Usage: node --env-file=.env.local scripts/upload-signatures.mjs <folder>')
  process.exit(1)
}

const manifest = JSON.parse(await readFile(join(folder, 'manifest.json'), 'utf8'))
const rows = await Promise.all(
  manifest.map(async ({ id, name, document, position, file }) => ({
    id,
    name,
    document,
    position,
    image: `data:image/png;base64,${(await readFile(join(folder, file))).toString('base64')}`,
  })),
)

const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
const { error } = await supabase.from('signatories').upsert(rows)
if (error) {
  console.error(`Could not save the signatures: ${error.message}`)
  process.exit(1)
}
console.log(`Saved ${rows.length} signatures: ${rows.map((row) => `${row.name} (${row.document})`).join(', ')}`)
