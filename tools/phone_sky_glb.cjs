// The phone's starfield as models (assets/models/phone_sky.glb and phone_sky_patch.glb): the faces from
// src/shared/phoneSky.ts, in scene coordinates, with an unlit material. The phone's explorer fogs a scene's own
// materials, so the starfield drawn with MeshRenderer planes was fogged out past a few hundred metres (playtest on
// mobile: only the floor showed, "a fog all around"); a glTF material with KHR_materials_unlit skips the fog (as the
// dome's black ball does). Run: node tools/phone_sky_glb.cjs
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')
const ROOT = path.join(__dirname, '..')
const tmp = path.join(require('os').tmpdir(), `phoneSky-${process.pid}.cjs`)
execFileSync(path.join(ROOT, 'node_modules/.bin/esbuild'), [path.join(ROOT, 'src/shared/phoneSky.ts'), '--bundle', '--format=cjs', '--platform=node', `--outfile=${tmp}`, '--log-level=error'])
const sky = require(tmp)
fs.unlinkSync(tmp)
const { DECK_RECT, TILE_M, SIDE } = sky.PHONE_SKY_LAYOUT

/** A face's four corners in the scene (and its UVs, a tile every TILE_M metres): its plane is the floor / ceiling
 *  (rot x 90), a wall along x (rot y 0 / 180) or along z (rot y +-90). */
function corners(p) {
  const hx = p.scale.x / 2, hy = p.scale.y / 2, c = p.pos
  if (p.rot.x === 90) return [[c.x - hx, c.y, c.z - hy], [c.x + hx, c.y, c.z - hy], [c.x + hx, c.y, c.z + hy], [c.x - hx, c.y, c.z + hy]].map((v) => [v, [v[0] / TILE_M, v[2] / TILE_M]])
  if (Math.abs(p.rot.y) === 90) return [[c.x, c.y - hy, c.z - hx], [c.x, c.y - hy, c.z + hx], [c.x, c.y + hy, c.z + hx], [c.x, c.y + hy, c.z - hx]].map((v) => [v, [v[2] / TILE_M, v[1] / TILE_M]])
  return [[c.x - hx, c.y - hy, c.z], [c.x + hx, c.y - hy, c.z], [c.x + hx, c.y + hy, c.z], [c.x - hx, c.y + hy, c.z]].map((v) => [v, [v[0] / TILE_M, v[1] / TILE_M]])
}

function glb(planes, out) {
  const pos = [], uv = [], idx = []
  for (const p of planes) {
    const base = pos.length / 3
    for (const [v, t] of corners(p)) { pos.push(v[0], v[1], -v[2]); uv.push(t[0], 1 - t[1]) } // glTF is right-handed: z flips
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  const img = fs.readFileSync(path.join(ROOT, 'assets/images/phone_sky.jpg'))
  const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)])
  const P = pad(Buffer.from(new Float32Array(pos).buffer)), U = pad(Buffer.from(new Float32Array(uv).buffer))
  const I = pad(Buffer.from(new Uint32Array(idx).buffer)), J = pad(img)
  const bin = Buffer.concat([P, U, I, J])
  const min = [0, 1, 2].map((k) => Math.min(...pos.filter((_, i) => i % 3 === k)))
  const max = [0, 1, 2].map((k) => Math.max(...pos.filter((_, i) => i % 3 === k)))
  const json = {
    asset: { version: '2.0', generator: 'tools/phone_sky_glb.cjs' },
    extensionsUsed: ['KHR_materials_unlit'],
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'phone_sky' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, material: 0 }] }],
    materials: [{ name: 'PhoneSky', doubleSided: true, extensions: { KHR_materials_unlit: {} }, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 1 } }],
    textures: [{ source: 0, sampler: 0 }], samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
    images: [{ bufferView: 3, mimeType: 'image/jpeg' }],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: pos.length * 4, target: 34962 },
      { buffer: 0, byteOffset: P.length, byteLength: uv.length * 4, target: 34962 },
      { buffer: 0, byteOffset: P.length + U.length, byteLength: idx.length * 4, target: 34963 },
      { buffer: 0, byteOffset: P.length + U.length + I.length, byteLength: img.length }
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: pos.length / 3, type: 'VEC3', min, max },
      { bufferView: 1, componentType: 5126, count: uv.length / 2, type: 'VEC2' },
      { bufferView: 2, componentType: 5125, count: idx.length, type: 'SCALAR' }
    ]
  }
  const J2 = Buffer.from(JSON.stringify(json)); const Jp = Buffer.concat([J2, Buffer.alloc((4 - (J2.length % 4)) % 4, 0x20)])
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + Jp.length + 8 + bin.length, 8)
  const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b }
  fs.writeFileSync(out, Buffer.concat([head, ch(Jp.length, 0x4e4f534a), Jp, ch(bin.length, 0x004e4942), bin]))
  console.log(path.relative(ROOT, out), planes.length, 'faces', Math.round((12 + 8 + Jp.length + 8 + bin.length) / 1024), 'KB', 'min', min.map(Math.round), 'max', max.map(Math.round))
}

glb(sky.phoneSkyPlanes(SIDE, sky.PHONE_SKY_TOP, TILE_M, DECK_RECT), path.join(ROOT, 'assets/models/phone_sky.glb'))
glb(sky.skyFloor(DECK_RECT, sky.SKY_INSET, TILE_M), path.join(ROOT, 'assets/models/phone_sky_patch.glb'))
