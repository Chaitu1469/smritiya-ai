class PcmCaptureWorkletProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this._buffer = []
    this._chunkSize = 2048
  }

  process(inputs) {
    const input = inputs[0]
    if (!input || !input[0]) return true
    const channel = input[0]
    for (let i = 0; i < channel.length; i++) {
      this._buffer.push(channel[i])
    }
    while (this._buffer.length >= this._chunkSize) {
      const slice = new Float32Array(this._buffer.splice(0, this._chunkSize))
      this.port.postMessage(slice, [slice.buffer])
    }
    return true
  }
}

registerProcessor('pcm-capture-worklet', PcmCaptureWorkletProcessor)
