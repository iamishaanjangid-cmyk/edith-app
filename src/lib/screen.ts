export async function captureScreenFrame(): Promise<File> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error(
      'Screen capture is not supported on this device. Try Chrome or Edge on desktop.'
    );
  }

  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
  try {
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    await video.play();
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    );

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    if (!canvas.width || !canvas.height) {
      throw new Error('Could not capture the screen.');
    }
    canvas.getContext('2d')!.drawImage(video, 0, 0);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png')
    );
    if (!blob) throw new Error('Could not capture the screen.');
    return new File([blob], 'screen-capture.png', { type: 'image/png' });
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}
