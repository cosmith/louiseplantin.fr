import { createRemoteJWKSet, jwtVerify } from 'jose'
import { handle } from './app.js'
import { email } from './model.js'

export function isEditor(address, allowed) {
  if (!email(address) || typeof allowed !== 'string') return false
  const editors = allowed.split(',').map(value => value.trim().toLowerCase())
  return editors.every(email) && editors.includes(address.toLowerCase())
}

async function verifyEditor(request, env) {
  const issuer = env.ACCESS_TEAM
  const token = request.headers.get('Cf-Access-Jwt-Assertion')
  if (!token || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)
    || !env.ACCESS_AUD || !env.EDITOR_EMAILS) return false
  try {
    const jwks = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer))
    const { payload } = await jwtVerify(token, jwks, {
      issuer, audience: env.ACCESS_AUD, algorithms: ['RS256'], requiredClaims: ['exp', 'sub', 'email'],
    })
    return isEditor(payload.email, env.EDITOR_EMAILS)
  } catch {
    return false
  }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).hostname !== 'test-v3.louiseplantin.fr') {
      return new Response(null, { status: 404 })
    }
    const response = await handle(request, env, verifyEditor)
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive')
    return response
  },
}
