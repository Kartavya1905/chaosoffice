import type { ExecutionEvent } from "@/types/domain";

/**
 * Quiet cues made in the browser, only for things that really happened.
 * Sound is off until someone turns it on.
 */
export class OfficeSound {
  private context: AudioContext | null = null;

  play(event: ExecutionEvent, volume: number) {
    switch (event.type) {
      case "tool_result":
        return this.notes([[880, 0, 0.05]], volume * 0.35);
      case "tool_error":
      case "model_error":
        return this.notes([[220, 0, 0.14], [185, 0.1, 0.18]], volume * 0.6);
      case "handoff":
        return this.notes([[523, 0, 0.09], [784, 0.08, 0.14]], volume * 0.6);
      case "run_finished":
        return this.notes(event.outcome === "recovered" ? [[523, 0, 0.2], [659, 0.14, 0.2], [784, 0.28, 0.4]] : [[392, 0, 0.25], [330, 0.2, 0.4]], volume);
    }
  }

  private notes(list: [frequency: number, at: number, length: number][], volume: number) {
    this.context ??= new AudioContext();
    const { context } = this;
    void context.resume();
    for (const [frequency, at, length] of list) {
      const tone = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + at;
      tone.type = "sine";
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume * 0.18, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length + 0.12);
      tone.connect(gain).connect(context.destination);
      tone.start(start);
      tone.stop(start + length + 0.15);
    }
  }

  close() {
    void this.context?.close();
    this.context = null;
  }
}
