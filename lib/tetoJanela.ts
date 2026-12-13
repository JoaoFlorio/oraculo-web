// 13/12 (varredura 3): teto simples de eventos por janela de tempo (em memória — o web roda em 1 processo no Railway,
// mesmo raciocínio do balde do proxy.ts). Usado para não deixar uma rota pública gravar no banco sem limite.
export class TetoJanela {
  private inicio = 0
  private usados = 0
  private readonly max: number
  private readonly janelaMs: number
  constructor(max: number, janelaMs: number) { this.max = max; this.janelaMs = janelaMs }
  /** true = ainda cabe (e já conta); false = passou do teto nesta janela. */
  permite(agora = Date.now()): boolean {
    if (agora - this.inicio >= this.janelaMs) { this.inicio = agora; this.usados = 0 }
    if (this.usados >= this.max) return false
    this.usados++
    return true
  }
}
