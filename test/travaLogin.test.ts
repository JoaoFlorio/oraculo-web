import test from 'node:test'
import assert from 'node:assert/strict'
import { reservar, devolver, duracaoTravaMs, LIMITE_ERROS, type Trava } from '../lib/travaLoginRegra.ts'

/* 13/12 (varredura 3): a trava de login conta a tentativa ANTES do bcrypt. Antes a decisão usava a trava lida no início
 * e o erro só era contado depois do bcrypt — 1.000 pedidos simultâneos passavam todos pela checagem. */
const T0 = 1_800_000_000_000

test('duração: nada antes de 5 erros; 15 min, 30 min e teto de 1 h', () => {
  assert.equal(duracaoTravaMs(4), 0)
  assert.equal(duracaoTravaMs(5), 15 * 60_000)
  assert.equal(duracaoTravaMs(6), 30 * 60_000)
  assert.equal(duracaoTravaMs(7), 3600_000)
  assert.equal(duracaoTravaMs(20), 3600_000)
})

test('rajada de 1.000 pedidos "ao mesmo tempo": só 5 chegam a conferir a senha', () => {
  // cada pedido reserva antes de conferir (o Postgres serializa os UPDATEs na mesma linha)
  let t: Trava = { n: 0, until: 0 }
  let conferidos = 0
  for (let i = 0; i < 1000; i++) {
    const r = reservar(t, T0 + i)   // todos dentro do mesmo segundo
    if (!r) continue
    t = r; conferidos++
  }
  assert.equal(conferidos, LIMITE_ERROS)
  assert.equal(t.until, T0 + (LIMITE_ERROS - 1) + 15 * 60_000)
})

test('depois que a trava vence: 1 tentativa e trava de novo, dobrando', () => {
  const t: Trava = { n: 5, until: T0 }
  const r = reservar(t, T0 + 1)!
  assert.deepEqual(r, { n: 6, until: T0 + 1 + 30 * 60_000 })
  assert.equal(reservar(r, T0 + 2), null)
})

test('senha certa sem o código 2FA devolve a reserva e desfaz a trava que ELA pôs', () => {
  // dono que errou 4 vezes acerta a senha (5ª reserva trava) → devolve: volta a 4, destravado, e consegue mandar o código
  const r = reservar({ n: 4, until: 0 }, T0)!
  assert.equal(r.n, 5)
  const d = devolver(r, r)
  assert.deepEqual(d, { n: 4, until: 0 })
  assert.ok(reservar(d, T0 + 1))
  // trava vencida de ataque antigo (n = 5): o dono com 2FA não fica preso 30 min por acertar a senha
  const r2 = reservar({ n: 5, until: T0 - 1 }, T0)!
  const d2 = devolver(r2, r2)
  assert.equal(d2.n, 5)
  assert.ok(reservar(d2, T0 + 1))
})

test('devolver não desfaz trava posta por OUTRO pedido', () => {
  const a = reservar({ n: 3, until: 0 }, T0)!     // n = 4, sem trava
  const b = reservar(a, T0 + 1)!                  // n = 5, trava (pedido B, código errado)
  const d = devolver(b, a)                        // A devolve (sem código): trava de B continua
  assert.equal(d.n, 4)
  assert.equal(d.until, b.until)
  assert.equal(reservar(d, T0 + 2), null)
})
