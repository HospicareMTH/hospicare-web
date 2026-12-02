// @types/pdfkit 0.17 no declara estas partes de pdfkit 0.21, que la carpeta usa con las imágenes adjuntas.
declare namespace PDFKit.Mixins {
  interface ImageOption {
    scaleDown?: [number, number] | undefined;
  }

  interface PDFImage {
    openImage(src: ImageSrc): unknown;
  }
}
