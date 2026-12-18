import { mkdir, writeFile } from 'node:fs/promises'
import { translations } from '../src/i18n.ts'

const destination = new URL('../src/fonts/', import.meta.url)
const notices = new URL('../public/font-licenses/', import.meta.url)
const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const chinese = (text) => [...new Set(text.match(/\p{Script=Han}|[\u3000-\u303f\uff00-\uffef]/gu))].sort().join('')

async function request(url) {
  const response = await fetch(url, { headers: { 'user-agent': userAgent } })
  if (!response.ok) throw new Error(`${url.hostname}: HTTP ${response.status}`)
  return response
}

async function saveFont(name, family, weights, text) {
  const api = new URL('https://fonts.googleapis.com/css2')
  api.searchParams.set('family', `${family}:wght@${weights}`)
  if (text) api.searchParams.set('text', text)
  const css = await (await request(api)).text()
  const face = text ? css : css.split('/* latin */').at(-1)
  const fontUrl = new URL(face.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/)?.[1])
  const font = Buffer.from(await (await request(fontUrl)).arrayBuffer())
  if (font.toString('ascii', 0, 4) !== 'wOF2') throw new Error(`${name}: expected WOFF2`)
  await writeFile(new URL(`${name}.woff2`, destination), font)
}

const licenses = ['inter', 'notoserifsc', 'notosanssc']
const simplified = translations['zh-CN']
const poetry = Object.values(simplified.blessing.gifts).flatMap(({ title, message }) => [title, message])
const serif = chinese([...simplified.title, ...simplified.blessing.guardianTitle, simplified.sound.title, simplified.prologue.title, ...poetry].join(''))
await mkdir(destination, { recursive: true })
await mkdir(notices, { recursive: true })
await Promise.all([
  saveFont('inter-latin', 'Inter', '400..700'),
  saveFont('noto-language-labels', 'Noto Sans SC', '600', '简繁'),
  saveFont('noto-serif-sc', 'Noto Serif SC', '500', serif),
  saveFont('noto-sans-sc', 'Noto Sans SC', '400..650', chinese(JSON.stringify(simplified))),
  ...licenses.map(async (family) => {
    const source = new URL(`https://raw.githubusercontent.com/google/fonts/main/ofl/${family}/OFL.txt`)
    const license = await (await request(source)).text()
    await writeFile(new URL(`${family}-OFL.txt`, notices), license)
  }),
])
