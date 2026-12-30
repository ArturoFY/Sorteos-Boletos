class SoundManager {
  private ctx: AudioContext | null = null;
  private enabled: boolean = true;

  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  private playTone(freq: number, type: OscillatorType, duration: number, vol: number = 0.1) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    
    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  playTick() {
    this.playTone(800, 'sine', 0.1, 0.05);
  }

  playCountdown() {
    this.playTone(440, 'square', 0.2, 0.1);
  }

  playWinner() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    
    // Festive celebratory fanfare arpeggio + grand major finale chord
    const notes = [
      { f: 523.25, t: 0, d: 0.22, v: 0.12 },    // C5
      { f: 659.25, t: 110, d: 0.22, v: 0.12 },  // E5
      { f: 783.99, t: 220, d: 0.25, v: 0.13 },  // G5
      { f: 1046.50, t: 340, d: 0.65, v: 0.15 }, // C6
      { f: 1318.51, t: 480, d: 0.85, v: 0.13 }, // E6
      { f: 1567.98, t: 480, d: 0.9, v: 0.1 },   // G6
    ];
    notes.forEach((n) => {
      setTimeout(() => {
        this.playTone(n.f, 'triangle', n.d, n.v);
      }, n.t);
    });
  }

  playLoser() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    
    // Play a sad buzz
    this.playTone(150, 'sawtooth', 0.4, 0.1);
    setTimeout(() => {
      this.playTone(100, 'sawtooth', 0.6, 0.1);
    }, 300);
  }
}

export const sounds = new SoundManager();
