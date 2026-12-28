import { readSaved, save } from "./storage.ts";

const STORAGE_KEY = "sound";
const NOISE_SECONDS = 0.2;
/** Too quiet to hear. A sound cannot fade to nothing at all. */
const SILENCE = 0.001;

/** Off at first, because nobody expects a page to make noise. */
export const sound = $state({ isOn: readSaved(STORAGE_KEY) === "on", volume: 1 });

/** One knock of a sound, some seconds after it starts. */
interface Knock {
    after: number;
    pitch: number;
    volume: number;
    seconds: number;
}

let context: AudioContext | undefined;
let noise: AudioBuffer | undefined;

function createNoise({ sampleRate }: AudioContext): AudioBuffer {
    const buffer = new AudioBuffer({ length: sampleRate * NOISE_SECONDS, sampleRate });

    buffer.getChannelData(0).forEach((_, i, samples) => {
        samples[i] = Math.random() * 2 - 1;
    });

    return buffer;
}

/** Plays a short burst of noise around one pitch, like plastic touching plastic. */
function knock(audio: AudioContext, { after, pitch, volume, seconds }: Knock): void {
    noise ??= createNoise(audio);

    const start = audio.currentTime + after;
    const loudness = Math.max(volume * sound.volume, SILENCE);

    const source = new AudioBufferSourceNode(audio, { buffer: noise });
    const filter = new BiquadFilterNode(audio, { type: "bandpass", frequency: pitch, Q: 1.2 });
    const gain = new GainNode(audio, { gain: loudness });

    gain.gain.setValueAtTime(loudness, start);
    gain.gain.exponentialRampToValueAtTime(SILENCE, start + seconds);
    source.connect(filter).connect(gain).connect(audio.destination);
    source.start(start, 0, seconds);
}

/** Gets the sound ready. Browsers allow it only while a click or a key press is handled. */
export async function wakeSound(): Promise<void> {
    if (!sound.isOn) {
        return;
    }

    context ??= new AudioContext();
    await context.resume();
}

/** Plays one turn of a layer, each a little different, as on a real cube. */
export function playTurn(): void {
    if (!sound.isOn || context?.state !== "running") {
        return;
    }

    const pitch = 1400 + Math.random() * 500;

    knock(context, { after: 0, pitch, volume: 0.7, seconds: 0.06 });
    knock(context, { after: 0.03, pitch: pitch / 2, volume: 0.25, seconds: 0.12 });
}

export async function setSound(isOn: boolean): Promise<void> {
    sound.isOn = isOn;
    save(STORAGE_KEY, isOn ? "on" : "off");
    await wakeSound();
    playTurn();
}
