class Wallet {
  #balance = 0

  get balance() {
    return this.#balance
  }

  canAfford(amount) {
    return Number.isInteger(amount) && amount >= 1 && amount <= this.#balance
  }

  add(amount) {
    this.#balance += amount
  }

  topUp(amount = 1000) {
    if (this.#balance >= 1) return false
    this.#balance = amount
    return true
  }
}

class DiceGame {
  static PAYOUTS = { under: 1, seven: 4, over: 1 }

  rollDie() {
    return Math.floor(1 + Math.random() * 6)
  }

  outcomeOf(total) {
    if (total > 7) return 'over'
    if (total < 7) return 'under'
    return 'seven'
  }

  play(choice, amount) {
    const dice = [this.rollDie(), this.rollDie()]
    const total = dice[0] + dice[1]
    const won = this.outcomeOf(total) === choice
    const change = won ? DiceGame.PAYOUTS[choice] * amount : -amount
    return { dice, total, won, change }
  }
}

class Die {
  // Cube rotation [x, y] that brings each face to the front
  static ROTATIONS = {
    1: [0, 0],
    2: [0, -90],
    3: [-90, 0],
    4: [90, 0],
    5: [0, 90],
    6: [0, 180],
  }

  // Pip positions on a 3x3 grid (1 = top-left ... 9 = bottom-right)
  static PIPS = {
    1: [5],
    2: [1, 9],
    3: [1, 5, 9],
    4: [1, 3, 7, 9],
    5: [1, 3, 5, 7, 9],
    6: [1, 3, 4, 6, 7, 9],
  }

  constructor(element) {
    this.el = element
    this.rx = 0
    this.ry = 0
    this.cube = this.build()
  }

  build() {
    const tilt = document.createElement('div')
    tilt.className = 'tilt'
    const cube = document.createElement('div')
    cube.className = 'cube'

    for (let value = 1; value <= 6; value++) {
      const face = document.createElement('div')
      face.className = `face face-${value}`
      for (let cell = 1; cell <= 9; cell++) {
        const slot = document.createElement('span')
        if (Die.PIPS[value].includes(cell)) slot.className = 'pip'
        face.appendChild(slot)
      }
      cube.appendChild(face)
    }

    tilt.appendChild(cube)
    this.el.innerHTML = ''
    this.el.appendChild(tilt)
    return cube
  }

  // Next angle that lands on `target` after at least one full spin
  #spinTo(current, target) {
    const base = target + 360 * Math.ceil((current - target) / 360)
    return base + 360 * (1 + Math.floor(Math.random() * 2))
  }

  roll(value, duration) {
    const [fx, fy] = Die.ROTATIONS[value]
    this.rx = this.#spinTo(this.rx, fx)
    this.ry = this.#spinTo(this.ry, fy)

    this.cube.style.transitionDuration = `${duration}ms`
    this.cube.style.transform = `rotateX(${this.rx}deg) rotateY(${this.ry}deg)`

    this.el.classList.remove('tossing')
    void this.el.offsetWidth // restart the toss animation
    this.el.classList.add('tossing')
  }
}

class SoundFx {
  muted = false
  #ctx = null
  #noise = null

  // Created on the first click, because browsers block audio before a user gesture
  #context() {
    if (!this.#ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (!AudioCtx) return null
      this.#ctx = new AudioCtx()

      // One second of white noise, reused for every dice knock
      const rate = this.#ctx.sampleRate
      this.#noise = this.#ctx.createBuffer(1, rate, rate)
      const data = this.#noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    if (this.#ctx.state === 'suspended') this.#ctx.resume()
    return this.#ctx
  }

  toggle() {
    this.muted = !this.muted
    return this.muted
  }

  // A short, sharp knock: filtered noise with a fast fade
  #knock(ctx, when, volume, freq) {
    const src = ctx.createBufferSource()
    src.buffer = this.#noise

    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = freq
    filter.Q.value = 1.2

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(volume, when)
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.05)

    src.connect(filter).connect(gain).connect(ctx.destination)
    src.start(when, Math.random() * 0.9, 0.06)
  }

  // Dice bouncing: many knocks that spread out and fade as the dice slow down
  rattle(ms) {
    if (this.muted) return
    const ctx = this.#context()
    if (!ctx) return

    const start = ctx.currentTime
    const total = ms / 1000
    let t = 0
    while (t < total) {
      const progress = t / total
      const volume = 0.55 * (1 - progress * 0.6) * (0.6 + Math.random() * 0.4)
      this.#knock(ctx, start + t, volume, 1200 + Math.random() * 2800)
      t += 0.035 + progress * 0.09 + Math.random() * 0.03
    }
  }

  // The last thud when a die settles on the table
  land(delayMs) {
    if (this.muted) return
    const ctx = this.#context()
    if (!ctx) return

    const when = ctx.currentTime + delayMs / 1000
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.setValueAtTime(150, when)
    osc.frequency.exponentialRampToValueAtTime(45, when + 0.12)
    gain.gain.setValueAtTime(0.8, when)
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.15)
    osc.connect(gain).connect(ctx.destination)
    osc.start(when)
    osc.stop(when + 0.16)

    this.#knock(ctx, when, 0.7, 900)
  }

  #notes(frequencies, gap, length, type) {
    if (this.muted) return
    const ctx = this.#context()
    if (!ctx) return

    frequencies.forEach((freq, i) => {
      const when = ctx.currentTime + i * gap
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = type
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, when)
      gain.gain.exponentialRampToValueAtTime(0.25, when + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, when + length)
      osc.connect(gain).connect(ctx.destination)
      osc.start(when)
      osc.stop(when + length + 0.02)
    })
  }

  win() {
    this.#notes([523.25, 659.25, 783.99, 1046.5], 0.09, 0.35, 'triangle')
  }

  lose() {
    this.#notes([220, 164.81], 0.16, 0.4, 'triangle')
  }
}

class GameUI {
  static WIN = 'text-green-600'
  static LOSE = 'text-red-600'
  static NEUTRAL = 'text-felt-deep'
  static ROLL_MS = 1200

  constructor(wallet, game, sound) {
    this.wallet = wallet
    this.game = game
    this.sound = sound
    this.busy = false

    this.dice = [
      new Die(document.querySelector('#die1')),
      new Die(document.querySelector('#die2')),
    ]
    this.buttons = document.querySelectorAll('.btns')
    this.resultEl = document.querySelector('#result')
    this.displayEl = document.querySelector('#display')
    this.balanceEl = document.querySelector('#balance')
    this.topUpBtn = document.querySelector('#topUp')
    this.betInput = document.querySelector('#bet')
    this.soundBtn = document.querySelector('#sound')

    this.bindEvents()
    this.renderBalance()
  }

  get betAmount() {
    return Number(this.betInput.value)
  }

  bindEvents() {
    this.topUpBtn.addEventListener('click', () => this.handleTopUp())
    this.soundBtn.addEventListener('click', () => this.handleSoundToggle())
    this.buttons.forEach((btn) =>
      btn.addEventListener('click', () => this.handlePlay(btn.id))
    )
  }

  handleSoundToggle() {
    const muted = this.sound.toggle()
    this.soundBtn.textContent = muted ? 'Sound off' : 'Sound on'
    this.soundBtn.setAttribute('aria-pressed', String(!muted))
  }

  handleTopUp() {
    if (this.wallet.topUp()) {
      this.renderBalance()
      this.showResult('Balance added. Place your bet', null)
    }
  }

  async handlePlay(choice) {
    if (this.busy) return

    const amount = this.betAmount
    if (!this.wallet.canAfford(amount)) {
      this.showResult('Enter a valid bet or add money', false)
      this.topUpBtn.classList.remove('hidden')
      return
    }
    this.topUpBtn.classList.add('hidden')

    const { dice, total, won, change } = this.game.play(choice, amount)

    this.setBusy(true)
    this.showResult('Rolling...', null)
    await this.animateRoll(dice)

    this.wallet.add(change)
    this.displayEl.textContent = `Total: ${total}`
    this.showResult(
      won ? `You won $${change} (${total})` : `You lost. The total was ${total}`,
      won
    )
    won ? this.sound.win() : this.sound.lose()
    this.renderBalance()
    this.setBusy(false)
  }

  animateRoll(finalValues) {
    return new Promise((resolve) => {
      this.displayEl.textContent = 'Total: ...'
      this.dice.forEach((die, i) => {
        const ms = GameUI.ROLL_MS + i * 250
        die.roll(finalValues[i], ms)
        this.sound.rattle(ms)
        this.sound.land(ms)
      })
      setTimeout(resolve, GameUI.ROLL_MS + 250 + 150)
    })
  }

  setBusy(isBusy) {
    this.busy = isBusy
    this.buttons.forEach((btn) => (btn.disabled = isBusy))
    this.buttons.forEach((btn) => btn.classList.toggle('opacity-50', isBusy))
  }

  renderBalance() {
    this.balanceEl.textContent = '$ ' + this.wallet.balance
  }

  showResult(text, won) {
    this.resultEl.textContent = text
    this.resultEl.classList.remove(GameUI.WIN, GameUI.LOSE, GameUI.NEUTRAL)
    this.resultEl.classList.add(
      won === null ? GameUI.NEUTRAL : won ? GameUI.WIN : GameUI.LOSE
    )
  }
}

new GameUI(new Wallet(), new DiceGame(), new SoundFx())
