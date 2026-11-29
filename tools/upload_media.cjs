// Uploads Heliovora's long videos (the documentary, translated briefings) to Galaxy Gardeners' media storage (its S3
// bucket, served by its CloudFront domain), under heliovora/, and prints each public URL. Too big for the World's
// storage, so the scene streams them from there (scene.json allowedMediaHostnames).
// The bucket and keys come from the Galaxy Gardeners server's .env at run time; nothing is printed or written.
// Uses the server's own @aws-sdk/client-s3.
// Run: node tools/upload_media.cjs <local file> <key under heliovora/> [server dir]
const fs = require('fs')
const path = require('path')
const os = require('os')
const [file, key, serverDir = path.join(os.homedir(), 'Git/galaxy-gardeners-server')] = process.argv.slice(2)
if (!file || !key) throw new Error('usage: node tools/upload_media.cjs <file> <key> [server dir]')
const env = {}
for (const line of fs.readFileSync(path.join(serverDir, '.env'), 'utf8').split('\n')) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
  if (m) env[m[1]] = m[2].trim().replace(/^"|"$/g, '')
}
const { S3Client, PutObjectCommand } = require(require.resolve('@aws-sdk/client-s3', { paths: [serverDir] }))
const s3 = new S3Client({ region: env.AWS_REGION, credentials: { accessKeyId: env.AWS_ACCESS_KEY_ID, secretAccessKey: env.AWS_SECRET_ACCESS_KEY } })
const types = { '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.png': 'image/png', '.jpg': 'image/jpeg', '.vtt': 'text/vtt' }
const Key = `heliovora/${key}`
s3.send(new PutObjectCommand({
  Bucket: env.AWS_S3_BUCKET, Key, Body: fs.readFileSync(file),
  ContentType: types[path.extname(file)] || 'application/octet-stream',
  CacheControl: 'public, max-age=31536000, immutable' // versioned names: a new cut gets a new name
})).then(() => {
  console.log(`https://${env.AWS_CLOUDFRONT_DOMAIN.replace(/^https?:\/\//, '').replace(/\/$/, '')}/${Key}`)
}).catch((e) => { console.error('upload failed:', e.name, e.message); process.exit(1) })
