export type ShowEffect = 'tick' | 'start' | 'reveal' | 'finale' | 'buzz';

export const moderatorLines = {
  start: [
    'Hände an die Handys. Jetzt geht es los!',
    'Bühne frei. Euer Einsatz!',
    'Diese Runde hat heute Abend schon bessere Laune als ich. Los geht es!',
  ],
  reveal: [
    'Zeit für die Auflösung!',
    'Was hat der Stammtisch gesagt? Wir schauen nach.',
    'Festhalten. Jetzt gibt es Punkte!',
  ],
  finale: [
    'Das war die letzte Runde. Hier kommt die Siegerehrung!',
    'Applaus für alle. Und etwas mehr Applaus für die Spitze!',
  ],
} as const;

export class ShowSound {
  #context?: AudioContext;
  #volume?: GainNode;
  #active = new Set<AudioScheduledSourceNode>();
  #enabled = false;
  voiceEnabled = true;

  get enabled() {
    return this.#enabled;
  }

  async enable() {
    // Voice can be available even when the browser lacks Web Audio.
    this.#enabled = true;
    if (typeof AudioContext !== 'undefined') {
      this.#context ??= new AudioContext();
      if (!this.#volume) {
        this.#volume = this.#context.createGain();
        this.#volume.gain.value = 0.24;
        this.#volume.connect(this.#context.destination);
      }
      try {
        await this.#context.resume();
      } catch {
        // The next local interaction can try again.
      }
    }
  }

  disable() {
    this.#enabled = false;
    this.stop();
  }

  effect(effect: ShowEffect) {
    if (!this.#enabled || this.#context?.state !== 'running') return;
    switch (effect) {
      case 'tick':
        this.#pulse(680, 520, 0.075, 'sine');
        break;
      case 'start':
        this.#pulse(310, 820, 0.23, 'triangle');
        break;
      case 'reveal':
        this.#pulse(430, 210, 0.19, 'triangle');
        this.#burst(0.13, 2800);
        break;
      case 'finale':
        this.#pulse(110, 30, 0.4, 'sine');
        this.#burst(0.55, 3500);
        break;
      case 'buzz':
        this.#pulse(230, 120, 0.17, 'square');
        break;
    }
  }

  speak(line: string) {
    if (!this.#enabled || !this.voiceEnabled || !line.trim()
      || typeof SpeechSynthesisUtterance === 'undefined'
      || typeof window.speechSynthesis === 'undefined') return;

    const speech = window.speechSynthesis;
    const voice = speech.getVoices().find(candidate => /^de(?:[-_]|$)/i.test(candidate.lang) && candidate.localService);
    const message = new SpeechSynthesisUtterance(line);
    if (voice) message.voice = voice;
    message.lang = 'de-DE';
    message.rate = 0.98;
    message.pitch = 1.03;
    speech.cancel();
    speech.speak(message);
  }

  announce(phase: keyof typeof moderatorLines) {
    const lines = moderatorLines[phase];
    this.speak(lines[Math.floor(Math.random() * lines.length)]);
  }

  stop() {
    for (const source of this.#active) source.stop();
    this.#active.clear();
    if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
  }

  #pulse(from: number, to: number, duration: number, shape: OscillatorType) {
    const context = this.#context;
    if (!context) return;
    const oscillator = context.createOscillator();
    oscillator.type = shape;
    oscillator.frequency.setValueAtTime(from, context.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(to, context.currentTime + duration);
    this.#schedule(oscillator, duration, shape === 'square' ? 0.16 : 0.42);
  }

  #burst(duration: number, cutoff: number) {
    const context = this.#context;
    if (!context) return;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let index = 0; index < channel.length; index += 1) channel[index] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    this.#schedule(source, duration, 0.24, filter);
  }

  #schedule(source: AudioScheduledSourceNode, duration: number, amplitude: number, filter?: AudioNode) {
    const context = this.#context;
    if (!context || !this.#volume) return;
    const start = context.currentTime;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.001, start);
    envelope.gain.linearRampToValueAtTime(amplitude, start + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
    if (filter) {
      source.connect(filter);
      filter.connect(envelope);
    } else {
      source.connect(envelope);
    }
    envelope.connect(this.#volume);
    this.#active.add(source);
    source.addEventListener('ended', () => {
      this.#active.delete(source);
      source.disconnect();
      filter?.disconnect();
      envelope.disconnect();
    }, { once: true });
    source.start(start);
    source.stop(start + duration);
  }
}
