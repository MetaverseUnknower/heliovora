import { isServer } from '@dcl/sdk/network'
import { startClient } from './client'
import { LOCAL_RUN } from './config'
import { startServer } from './server'

export function main() {
  if (isServer()) {
    if (!LOCAL_RUN) startServer()
  } else startClient()
}
