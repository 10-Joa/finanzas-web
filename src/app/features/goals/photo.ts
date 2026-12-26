/** Lado mayor de la foto que se guarda: de sobra para la pantalla más ancha. */
const SIDE = 1600;

/**
 * Reduce una foto y la pasa a JPEG. Las del celular pesan más de los 5 MB que acepta el servidor y guardan dónde se tomaron: al
 * dibujarla de nuevo ese dato no va. `null` si el navegador no la entiende.
 */
export async function shrinkPhoto(file: Blob): Promise<Blob | null> {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file);
  } catch {
    return null;
  }
  const scale = Math.min(1, SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  if (!context) {
    return null;
  }
  // Un PNG transparente saldría negro
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
}
