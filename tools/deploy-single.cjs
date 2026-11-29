// Deploys like `npm run deploy`, but in the SDK's single request rather than its batched upload (which it uses above
// 50 MB): on Nov 29 every batched upload to the worlds content server timed out at Cloudflare (524) on its first
// request, an empty World included, while the server itself answered at once. The single request skips the files the
// server already has. The SDK reads this threshold from its module when it uploads, so it's raised here, in memory.
// Run: node tools/deploy-single.cjs deploy --target-content https://worlds-content-server.decentraland.org --skip-build
const path = require('path')
const dist = path.join(__dirname, '..', 'node_modules', '@dcl', 'sdk-commands', 'dist')
const upload = require(path.join(dist, 'commands', 'deploy', 'upload.js'))
upload.MIN_PARTIAL_DEPLOYMENT_BYTES = Number.MAX_SAFE_INTEGER
console.log('[deploy] one request, the files the server lacks only')
require(path.join(dist, 'index.js'))
