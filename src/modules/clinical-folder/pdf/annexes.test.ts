// @vitest-environment node

import { degrees } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { placeRotatedPage } from "./annexes";

const PAGE_SIZE = { width: 300, height: 400 };
const BOX = { x: 42, y: 100, width: 500, height: 600 };
const A4_HEIGHT = 841.89;

describe("RF-DOC-05: ajuste de las hojas de un PDF adjunto", () => {
  it("RF-DOC-05: agranda la hoja hasta llenar el lugar, centrada y sin deformarla", () => {
    const placement = placeRotatedPage(PAGE_SIZE, 0, BOX);

    expect(placement.xScale).toBe(1.5);
    expect(placement.yScale).toBe(1.5);
    expect(placement.x).toBeCloseTo(67);
    expect(placement.y).toBeCloseTo(A4_HEIGHT - 700);
    expect(placement.rotate).toEqual(degrees(-0));
  });

  it("RF-DOC-05: una hoja girada se ve como en un visor, sin girar la hoja de la carpeta", () => {
    const placement = placeRotatedPage(PAGE_SIZE, 90, BOX);
    const shownHeight = PAGE_SIZE.width * 1.25;
    const bottom = A4_HEIGHT - 700 + (BOX.height - shownHeight) / 2;

    expect(placement.xScale).toBe(1.25);
    expect(placement.x).toBeCloseTo(42);
    expect(placement.y).toBeCloseTo(bottom + PAGE_SIZE.width * 1.25);
    expect(placement.rotate).toEqual(degrees(-90));
  });

  it("RF-DOC-05: un giro negativo equivale a su giro positivo", () => {
    expect(placeRotatedPage(PAGE_SIZE, -270, BOX)).toEqual(
      placeRotatedPage(PAGE_SIZE, 90, BOX),
    );
  });
});
