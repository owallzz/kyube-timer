// SpeedStacks Stackmat Gen3 / Gen4 / Gen5 1200-baud RS-232 Audio Signal Decoder
// Connects via 3.5mm microphone / line-in jack using Web Audio API

export interface StackmatPacket {
  /** Status character: 'I'=idle, 'A'=hands ready (green), 'C'=hands on (red), 'L'=left hand, 'R'=right hand, 'S'=stopped, ' '=running */
  status: string;
  timeMs: number;
  running: boolean;
  ready: boolean;
  leftHand: boolean;
  rightHand: boolean;
}

export type StackmatListener = (packet: StackmatPacket) => void;

class StackmatDecoder {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private listener: StackmatListener | null = null;
  private running = false;

  // RS-232 bit-banging state (1200 baud, 8N1, inverted signal)
  private lastSample = 0;
  private lastBit = 0;
  private sameCount = 0;
  private bitBuffer: number[] = [];
  private byteBuffer: number[] = [];
  private lastTimeMs = -1;
  private lastPacketRunning = false;

  async start(onPacket: StackmatListener): Promise<void> {
    this.stop();
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone / audio input is not supported in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(2048, 1, 1);

    this.ctx = ctx;
    this.stream = stream;
    this.source = source;
    this.processor = processor;
    this.listener = onPacket;
    this.running = true;
    this.bitBuffer = [];
    this.byteBuffer = [];

    const samplesPerBit = ctx.sampleRate / 1200;

    processor.onaudioprocess = (event) => {
      if (!this.running) return;
      const input = event.inputBuffer.getChannelData(0);
      this.processSamples(input, samplesPerBit);
    };

    source.connect(processor);
    // Connect to destination with zero gain to keep ScriptProcessor ticking across browsers
    const mute = ctx.createGain();
    mute.gain.value = 0;
    processor.connect(mute);
    mute.connect(ctx.destination);
  }

  stop() {
    this.running = false;
    this.listener = null;
    try {
      this.processor?.disconnect();
      this.source?.disconnect();
      this.stream?.getTracks().forEach((t) => t.stop());
      this.ctx?.close();
    } catch {
      // ignore cleanup errors
    }
    this.processor = null;
    this.source = null;
    this.stream = null;
    this.ctx = null;
  }

  private processSamples(samples: Float32Array, samplesPerBit: number) {
    // Hysteresis threshold for Schmitt-trigger edge detection
    const threshold = 0.08;

    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      let bit = this.lastBit;
      if (s - this.lastSample > threshold) bit = 1;
      else if (this.lastSample - s > threshold) bit = 0;
      else if (s > 0.15) bit = 1;
      else if (s < -0.15) bit = 0;
      this.lastSample = s;

      if (bit === this.lastBit) {
        this.sameCount++;
      } else {
        const bitCount = Math.round(this.sameCount / samplesPerBit);
        if (bitCount > 0 && bitCount <= 12) {
          for (let b = 0; b < bitCount; b++) {
            this.pushBit(this.lastBit);
          }
        } else if (bitCount > 12) {
          // Idle gap between packets
          this.bitBuffer = [];
        }
        this.lastBit = bit;
        this.sameCount = 1;
      }
    }
  }

  private pushBit(bit: number) {
    // Wait for start bit (0)
    if (this.bitBuffer.length === 0 && bit !== 0) return;
    this.bitBuffer.push(bit);

    if (this.bitBuffer.length === 10) {
      // Verify stop bit (1)
      if (this.bitBuffer[9] === 1) {
        let byte = 0;
        for (let i = 0; i < 8; i++) {
          byte |= this.bitBuffer[1 + i] << i;
        }
        this.pushByte(byte);
      }
      this.bitBuffer = [];
    }
  }

  private pushByte(byte: number) {
    this.byteBuffer.push(byte);
    if (this.byteBuffer.length > 24) {
      this.byteBuffer.shift();
    }

    // Packet ends with CR (13) or LF (10)
    if (byte === 10 || byte === 13) {
      this.tryParsePacket(this.byteBuffer);
      this.byteBuffer = [];
    }
  }

  private tryParsePacket(bytes: number[]) {
    // Strip trailing CR/LF
    let end = bytes.length;
    while (end > 0 && (bytes[end - 1] === 10 || bytes[end - 1] === 13)) end--;
    const payload = bytes.slice(0, end);

    // Gen4/5 = 8 bytes (status + 6 digits + checksum); Gen3 = 7 bytes (status + 5 digits + checksum)
    if (payload.length !== 8 && payload.length !== 7) return;

    const status = String.fromCharCode(payload[0]);
    if (!'IASCLR '.includes(status)) return;

    const digitCount = payload.length - 2;
    const digits: number[] = [];
    let sum = 64;
    for (let i = 0; i < digitCount; i++) {
      const d = payload[1 + i] - 48;
      if (d < 0 || d > 9) return;
      digits.push(d);
      sum += d;
    }

    const checksum = payload[payload.length - 1];
    if (checksum !== sum) return;

    const min = digits[0];
    const sec = digits[1] * 10 + digits[2];
    const ms =
      digitCount === 6
        ? digits[3] * 100 + digits[4] * 10 + digits[5]
        : digits[3] * 100 + digits[4] * 10;

    const timeMs = (min * 60 + sec) * 1000 + ms;
    const isRunning =
      status === ' ' || (this.lastTimeMs >= 0 && timeMs > this.lastTimeMs);

    this.lastTimeMs = timeMs;
    this.lastPacketRunning = isRunning;

    this.listener?.({
      status,
      timeMs,
      running: this.lastPacketRunning,
      ready: status === 'A',
      leftHand: status === 'L' || status === 'C' || status === 'A',
      rightHand: status === 'R' || status === 'C' || status === 'A',
    });
  }
}

export const stackmatDecoder = new StackmatDecoder();
