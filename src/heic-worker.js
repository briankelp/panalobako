// Decode to an ImageBitmap off the UI thread. Free the decoder's WASM heap
// immediately after transferring the image to the scanner.
import decode, { init } from '@discourse/heic/decode.js'
import wasm from '../node_modules/@discourse/heic/codec/dec/heic_dec.wasm'
self.onmessage = async ({ data }) => {
  try {
    await init(await WebAssembly.compile(wasm), {
      locateFile: () => 'heic_dec.wasm',
    })
    const pixels = await decode(await data.arrayBuffer())
    const bitmap = await createImageBitmap(pixels)
    self.postMessage(bitmap, [bitmap])
  } catch {
    self.postMessage(null)
  }
}
