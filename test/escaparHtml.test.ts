import test from 'node:test'
import assert from 'node:assert/strict'
import { escaparHtml } from '../lib/escaparHtml.ts'

test('23/12: nome com HTML vira texto no e-mail', () => {
  assert.equal(escaparHtml('<a href="x">Oi</a>'), '&lt;a href=&quot;x&quot;&gt;Oi&lt;/a&gt;')
  assert.equal(escaparHtml("Zé & D'Ávila"), 'Zé &amp; D&#39;Ávila')
  assert.equal(escaparHtml(null), '')
})
