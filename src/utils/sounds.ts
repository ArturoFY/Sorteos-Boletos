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
    
    // Play a happy chord
    this.playTone(523.25, 'sine', 0.5, 0.1); // C5
    this.playTone(659.25, 'sine', 0.5, 0.1); // E5
    this.playTone(783.99, 'sine', 0.5, 0.1); // G5
    setTimeout(() => {
      this.playTone(1046.50, 'sine', 0.8, 0.1); // C6
    }, 150);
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
