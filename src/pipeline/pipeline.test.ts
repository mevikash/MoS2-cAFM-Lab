import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clusterSpectralEntities,
  computeMasterMaps,
  computeSavGolDerivative,
  destripeHorizontal,
  detectDefectsDoG,
  detectInGapPeaks,
  extractAnnulusIVAndCNR,
  invertHotColormap,
  parseScanFilename,
  phaseCrossCorrelation2D,
  runCompletePipeline,
} from './dsp';
import {
  DEFAULT_PIPELINE_PARAMS,
  type AlignedBiasFrame,
  type BiasPairInput,
  type SpectrumPoint,
} from './types';

function makeGaussianImage(
  size: number,
  blobs: Array<{ cx: number; cy: number; amp: number; sigma: number }>,
  base = 0.5
): Float32Array {
  const img = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = base;
      for (const b of blobs) {
        const d2 = (x - b.cx) ** 2 + (y - b.cy) ** 2;
        v += b.amp * Math.exp(-d2 / (2 * b.sigma * b.sigma));
      }
      img[y * size + x] = Math.max(0, Math.min(1, v));
    }
  }
  return img;
}

test('parseScanFilename parses MoS2 positive, zero, and negative bias filenames', () => {
  const pos = parseScanFilename('MoS2_0024__pos2p000V_a944183b.png');
  assert.ok(pos);
  assert.equal(pos.scanIndex, 24);
  assert.equal(pos.biasV, 2.0);

  const zero = parseScanFilename('MoS2_0064__neg0p000V_707b841a.png');
  assert.ok(zero);
  assert.equal(zero.scanIndex, 64);
  assert.equal(zero.biasV, 0);

  const neg = parseScanFilename('MoS2_0105__neg2p000V_c3ccb9d6.png');
  assert.ok(neg);
  assert.equal(neg.scanIndex, 105);
  assert.equal(neg.biasV, -2.0);
});

test('invertHotColormap exactly inverts matplotlib hot ramp endpoints and knees', () => {
  assert.equal(invertHotColormap(0, 0, 0), 0);
  assert.ok(Math.abs(invertHotColormap(255, 0, 0) - 0.375) < 1e-6);
  assert.ok(Math.abs(invertHotColormap(255, 255, 0) - 0.75) < 1e-6);
  assert.equal(invertHotColormap(255, 255, 255), 1);
});

test('phaseCrossCorrelation2D accurately recovers known 2D sub-pixel translation', () => {
  const size = 64;
  const ref = makeGaussianImage(size, [
    { cx: 22, cy: 20, amp: 0.4, sigma: 3.5 },
    { cx: 44, cy: 42, amp: 0.35, sigma: 4.0 },
  ], 0.1);
  const dxTrue = 4.3;
  const dyTrue = -2.7;
  const mov = makeGaussianImage(size, [
    { cx: 22 + dxTrue, cy: 20 + dyTrue, amp: 0.4, sigma: 3.5 },
    { cx: 44 + dxTrue, cy: 42 + dyTrue, amp: 0.35, sigma: 4.0 },
  ], 0.1);

  const res = phaseCrossCorrelation2D(ref, mov, size, 12);
  assert.ok(Math.abs(res.dx - dxTrue) < 0.35, `expected dx~${dxTrue}, got ${res.dx}`);
  assert.ok(Math.abs(res.dy - dyTrue) < 0.35, `expected dy~${dyTrue}, got ${res.dy}`);
  assert.ok(res.quality > 0.75, `expected high quality, got ${res.quality}`);
});

test('destripeHorizontal suppresses row-to-row DC offsets while keeping defect contrast', () => {
  const size = 64;
  const clean = makeGaussianImage(size, [{ cx: 32, cy: 32, amp: -0.35, sigma: 3.5 }], 0.55);
  const striped = new Float32Array(clean);
  for (let y = 0; y < size; y++) {
    const offset = y % 2 === 0 ? 0.15 : -0.15;
    for (let x = 0; x < size; x++) {
      striped[y * size + x] = Math.max(0, Math.min(1, striped[y * size + x] + offset));
    }
  }
  const fixed = destripeHorizontal(striped, size);
  // Compare background row variance before vs after
  const rowDiffBefore = Math.abs(striped[5 * size + 5] - striped[6 * size + 5]);
  const rowDiffAfter = Math.abs(fixed[5 * size + 5] - fixed[6 * size + 5]);
  assert.ok(rowDiffAfter < rowDiffBefore * 0.1, `row diff should collapse: ${rowDiffAfter} vs ${rowDiffBefore}`);
  // Defect core remains much darker than terrace
  const defectDrop = fixed[5 * size + 5] - fixed[32 * size + 32];
  assert.ok(defectDrop > 0.25, `defect contrast preserved: ${defectDrop}`);
});

test('detectDefectsDoG pinpoints two synthetic defects cleanly', () => {
  const size = 128;
  const master = makeGaussianImage(size, [
    { cx: 85, cy: 44, amp: 0.85, sigma: 4.5 },
    { cx: 36, cy: 86, amp: 0.75, sigma: 5.5 },
  ], 0.05);

  const detected = detectDefectsDoG(master, size, 86.0, 2.5, 14.0);
  assert.equal(detected.length, 2);
  // Sorted by yNm ascending -> first is (85, 44), second is (36, 86)
  assert.ok(Math.abs(detected[0].xPx - 85) < 1.5);
  assert.ok(Math.abs(detected[0].yPx - 44) < 1.5);
  assert.ok(Math.abs(detected[1].xPx - 36) < 1.5);
  assert.ok(Math.abs(detected[1].yPx - 86) < 1.5);
});

test('computeSavGolDerivative matches exact analytical derivative of quadratic curve', () => {
  // I(V) = 0.5 * V^2 - 0.3 * V + 0.1  =>  dI/dV = 1.0 * V - 0.3
  const voltages: number[] = [];
  const values: number[] = [];
  for (let i = 0; i <= 20; i++) {
    const v = Number((2.0 - i * 0.2).toFixed(2));
    voltages.push(v);
    values.push(0.5 * v * v - 0.3 * v + 0.1);
  }
  const { smoothed, derivative } = computeSavGolDerivative(voltages, values, 5);
  // Interior points should be exact for quadratic polynomial
  for (let i = 3; i < voltages.length - 3; i++) {
    const expectedDeriv = 1.0 * voltages[i] - 0.3;
    assert.ok(
      Math.abs(derivative[i] - expectedDeriv) < 1e-3,
      `at V=${voltages[i]}, got ${derivative[i]}, expected ${expectedDeriv}`
    );
    assert.ok(Math.abs(smoothed[i] - values[i]) < 1e-3);
  }
});

test('extractAnnulusIVAndCNR flags low-CNR frames and overlapping annuli accurately', () => {
  const size = 64;
  const fovNm = 86.0;
  // Frame 0: strong defect at (32, 32). Frame 1: flat noise-like terrace (zero contrast)
  const strongImg = makeGaussianImage(size, [{ cx: 32, cy: 32, amp: -0.45, sigma: 3.5 }], 0.6);
  // Add small deterministic ripple to strongImg background so sigma_bg > 0
  for (let i = 0; i < strongImg.length; i++) {
    strongImg[i] += ((i % 5) - 2) * 0.01;
  }
  const flatImg = new Float32Array(size * size);
  for (let i = 0; i < flatImg.length; i++) {
    flatImg[i] = 0.5 + (((i * 37) % 11) - 5) * 0.025;
  }

  const frames: AlignedBiasFrame[] = [
    {
      biasV: 1.5,
      size,
      raw1: strongImg,
      raw2: strongImg,
      aligned: strongImg,
      drift: {
        biasV: 1.5,
        intraDxNm: 0,
        intraDyNm: 0,
        intraPeakQuality: 1,
        repeatNoiseStd: 0.01,
        cumDxNm: 0,
        cumDyNm: 0,
        interConfidence: 1,
        interpolated: false,
        registrationSource: 'current',
      },
    },
    {
      biasV: 0.0,
      size,
      raw1: flatImg,
      raw2: flatImg,
      aligned: flatImg,
      drift: {
        biasV: 0.0,
        intraDxNm: 0,
        intraDyNm: 0,
        intraPeakQuality: 0,
        repeatNoiseStd: 0.02,
        cumDxNm: 0,
        cumDyNm: 0,
        interConfidence: 0,
        interpolated: true,
        registrationSource: 'interpolated',
      },
    },
  ];

  // Place a second defect close enough to trigger overlap flag
  const centers = [
    { id: 'D1', xPx: 32, yPx: 32 },
    { id: 'D2', xPx: 42, yPx: 32 }, // 10 px ~ 13.4 nm < r3(15) + r2(8.5)
  ];

  const { rawSpectrum, overlappingNeighborIds } = extractAnnulusIVAndCNR(
    frames,
    32,
    32,
    centers,
    'D1',
    fovNm,
    DEFAULT_PIPELINE_PARAMS
  );

  assert.equal(rawSpectrum[0].reliable, true);
  assert.ok(rawSpectrum[0].cnr > 4.0);
  assert.ok(rawSpectrum[0].iDiff < -0.2);
  assert.equal(rawSpectrum[1].reliable, false);
  assert.deepEqual(overlappingNeighborIds, ['D2']);
});

test('clusterSpectralEntities cleanly separates distinct defect spectral species', () => {
  const speciesA = [1, 1, 1, -0.5, -0.5];
  const speciesB = [-1, -1, -1, 0.8, 0.8];
  const terrace = [0, 0, 0, 0, 0];
  const matrix = [
    speciesA,
    speciesA.map((v) => v * 0.95),
    speciesB,
    terrace,
    terrace.map((v) => v + 0.01),
  ];

  const { assignments, coords2D, varianceExplained } = clusterSpectralEntities(matrix, 3);
  assert.equal(assignments[0], assignments[1]);
  assert.equal(assignments[3], assignments[4]);
  assert.notEqual(assignments[0], assignments[2]);
  assert.notEqual(assignments[0], assignments[3]);
  assert.equal(coords2D.length, 5);
  assert.ok(varianceExplained[0] + varianceExplained[1] > 0.9);
});

test('runCompletePipeline executes all 4 modules end-to-end on synthetic drifting stack', () => {
  const size = 64;
  const biases = [2.0, 1.5, 1.0, 0.5, 0.0, -0.4, -1.0, -2.0];
  const pairs: BiasPairInput[] = biases.map((biasV, idx) => {
    const driftX = idx * 0.6;
    const driftY = idx * 0.3;
    const amp1 = biasV > 0.2 ? -0.45 : biasV === -0.4 ? 0.35 : biasV === -2.0 ? -0.25 : 0;
    const amp2 = biasV > 0.2 ? -0.4 : biasV === -2.0 ? -0.42 : 0;
    const s1 = makeGaussianImage(size, [
      { cx: 42 + driftX, cy: 20 + driftY, amp: amp1, sigma: 3.0 },
      { cx: 18 + driftX, cy: 44 + driftY, amp: amp2, sigma: 3.5 },
    ], 0.55);
    const s2 = makeGaussianImage(size, [
      { cx: 42 + driftX + 0.3, cy: 20 + driftY, amp: amp1, sigma: 3.0 },
      { cx: 18 + driftX + 0.3, cy: 44 + driftY, amp: amp2, sigma: 3.5 },
    ], 0.55);
    return {
      biasV,
      scan1: { meta: { filename: `s1_${biasV}V.png`, url: '', scanIndex: idx * 2, biasV, scanOrderInBias: 1 }, size, data: s1 },
      scan2: { meta: { filename: `s2_${biasV}V.png`, url: '', scanIndex: idx * 2 + 1, biasV, scanOrderInBias: 2 }, size, data: s2 },
    };
  });

  const out = runCompletePipeline(pairs, 86.0, DEFAULT_PIPELINE_PARAMS);
  assert.equal(out.biasCount, 8);
  assert.equal(out.frameCount, 16);
  assert.equal(out.defects.length, 2);
  assert.equal(out.sweepOrder, 'descending');
  // Defect 1 had contrast inversion at -0.4 V
  assert.ok(out.defects.some((d) => d.contrastInversion));
  assert.ok(out.defects.some((d) => d.inGapWindows.length >= 1));
  assert.ok(out.defects[0].morphology.fwhmNm > 0);
  assert.ok(out.defects[0].morphology.jointClassification.length > 0);
  assert.ok(out.clusters.length >= 2);
});

test('runCompletePipeline tracks Dataset 3 (10 nm) broad defect with masked destriping and mid-gap inversion', async () => {
  const { getParamsForFov } = await import('./types');
  const size = 96;
  const fovNm = 10.0;
  const nmPerPx = fovNm / size;
  // Forward sweep +2.0 -> -2.0 V, 21 steps, single broad 4 nm defect (sigma ~ 1.8 nm)
  const biases = Array.from({ length: 21 }, (_, i) => Number((2.0 - i * 0.2).toFixed(2)));
  const pairs: BiasPairInput[] = biases.map((biasV, idx) => {
    const driftX = (idx / 20) * 1.4 / nmPerPx;
    const driftY = -(idx / 20) * 1.6 / nmPerPx;
    const amp =
      biasV >= 0.4
        ? -0.36
        : biasV <= -0.2 && biasV >= -0.6
          ? 0.34
          : biasV <= -1.6
            ? -0.28
            : 0.0;
    const sigmaPx = 1.8 / nmPerPx;
    const makeFrame = (dxPx: number) => {
      const img = makeGaussianImage(
        size,
        [{ cx: 5.0 / nmPerPx + driftX + dxPx, cy: 5.8 / nmPerPx + driftY, amp, sigma: sigmaPx }],
        0.55
      );
      // Add strong horizontal row striping like real cAFM
      for (let y = 0; y < size; y++) {
        const stripe = ((y * 17) % 7 - 3) * 0.025;
        for (let x = 0; x < size; x++) {
          img[y * size + x] = Math.max(0, Math.min(1, img[y * size + x] + stripe));
        }
      }
      return img;
    };
    return {
      biasV,
      scan1: {
        meta: { filename: `MoS2_${481 + idx * 2}.png`, url: '', scanIndex: 481 + idx * 2, biasV, scanOrderInBias: 1 },
        size,
        data: makeFrame(0),
      },
      scan2: {
        meta: { filename: `MoS2_${482 + idx * 2}.png`, url: '', scanIndex: 482 + idx * 2, biasV, scanOrderInBias: 2 },
        size,
        data: makeFrame(0.6),
      },
    };
  });

  const out = runCompletePipeline(pairs, fovNm, getParamsForFov(fovNm));
  assert.equal(out.sweepOrder, 'descending');
  assert.equal(out.defects.length, 1, `Expected 1 broad defect on 10 nm Dataset 3, got ${out.defects.length}`);
  assert.ok(out.defects[0].maxCnr >= 3.0, `Expected high CNR, got ${out.defects[0].maxCnr}`);
  assert.equal(out.defects[0].contrastInversion, true, 'Expected mid-gap contrast inversion');
  assert.ok(
    out.defects[0].inGapWindows.some((w) => w.polarityInverted && w.startV <= -0.2 && w.endV >= -0.6),
    'Expected detected polarity-inverted in-gap bias range'
  );
  assert.ok(out.defects[0].morphology.fovFraction >= 0.2, 'Expected broad halo morphology');
  assert.equal(out.clusters.length, 2, 'Single defect should cluster cleanly into Defect vs Terrace');
});

test('runCompletePipeline tracks Dataset 4 (10 nm) reverse sweep (-2V -> +2V) with large drift and border-adjacent defect', async () => {
  const { getParamsForFov } = await import('./types');
  const size = 96;
  const fovNm = 10.0;
  const nmPerPx = fovNm / size;
  // Reverse sweep -2.0 -> +2.0 V, defect starting near bottom edge (y=8.2 nm) drifting 3.2 nm upward!
  const biases = Array.from({ length: 21 }, (_, i) => Number((-2.0 + i * 0.2).toFixed(2)));
  const pairs: BiasPairInput[] = biases.map((biasV, idx) => {
    const frac = idx / 20;
    const driftX = (frac * 1.2) / nmPerPx;
    const driftY = -(frac * 3.0) / nmPerPx;
    const amp =
      biasV >= 0.4
        ? -0.35
        : biasV <= -0.3 && biasV >= -0.8
          ? 0.36
          : biasV <= -1.4
            ? -0.30
            : 0.0;
    const sigmaPx = 1.65 / nmPerPx;
    const s1 = makeGaussianImage(
      size,
      [{ cx: 4.6 / nmPerPx + driftX, cy: 8.2 / nmPerPx + driftY, amp, sigma: sigmaPx }],
      0.54
    );
    const s2 = makeGaussianImage(
      size,
      [{ cx: 4.6 / nmPerPx + driftX + 0.5, cy: 8.2 / nmPerPx + driftY, amp, sigma: sigmaPx }],
      0.54
    );
    return {
      biasV,
      scan1: {
        meta: { filename: `MoS2_${563 + idx * 2}.png`, url: '', scanIndex: 563 + idx * 2, biasV, scanOrderInBias: 1 },
        size,
        data: s1,
      },
      scan2: {
        meta: { filename: `MoS2_${564 + idx * 2}.png`, url: '', scanIndex: 564 + idx * 2, biasV, scanOrderInBias: 2 },
        size,
        data: s2,
      },
    };
  });

  const out = runCompletePipeline(pairs, fovNm, getParamsForFov(fovNm));
  assert.equal(out.sweepOrder, 'ascending');
  assert.equal(out.defects.length, 1, `Expected 1 tracked defect on Dataset 4, got ${out.defects.length}`);
  assert.ok(out.defects[0].maxCnr >= 2.5, `Expected reliable border-safe CNR, got ${out.defects[0].maxCnr}`);
  assert.equal(out.defects[0].contrastInversion, true, 'Expected polarity inversion on Dataset 4 reverse sweep');
  const maxDriftNm = out.frames.reduce(
    (m, f) => Math.max(m, Math.hypot(f.drift.cumDxNm, f.drift.cumDyNm)),
    0
  );
  assert.ok(maxDriftNm >= 1.8, `Expected large cumulative drift recovery >= 1.8 nm, got ${maxDriftNm}`);
});

test('destripeHorizontal preserves out-of-[0,1] physical range when clampUnit is false', () => {
  const size = 32;
  const img = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const streak = y % 2 === 0 ? 0.5 : -0.5;
    for (let x = 0; x < size; x++) {
      const bump = Math.hypot(x - 16, y - 16) < 4 ? 1.8 : 0;
      img[y * size + x] = -4.0 + streak + bump;
    }
  }
  const leveled = destripeHorizontal(img, size, false, false);
  assert.ok(leveled[2 * size + 2] < -2.0, `negative nm baseline preserved, got ${leveled[2 * size + 2]}`);
  assert.ok(Math.abs(leveled[2 * size + 2] - leveled[3 * size + 2]) < 1e-3, 'row streak removed');
  assert.ok(leveled[16 * size + 16] - leveled[2 * size + 2] > 1.5, 'bump height preserved');

  const leveledBroad = destripeHorizontal(img, size, true, false);
  assert.ok(leveledBroad[2 * size + 2] < -2.0, 'broad-feature mode preserves negative nm baseline');
  assert.ok(leveledBroad[16 * size + 16] - leveledBroad[2 * size + 2] > 1.5, 'broad-feature bump preserved');
});

test('detectInGapPeaks adapts threshold to unit (nA vs norm) and noise floor', () => {
  const makePt = (biasV: number, dIdV: number): SpectrumPoint => ({
    biasV,
    iDefect: 0,
    iBg: 0,
    sigmaBg: 0.05,
    iDiff: 0.1,
    cnr: 3.0,
    reliable: true,
    iDiffSmooth: 0.1,
    dIdV,
    normConductance: 0,
  });
  const mildSpectrum = [
    makePt(-0.6, 0.05),
    makePt(-0.4, 0.28),
    makePt(-0.2, 0.05),
  ];
  assert.equal(detectInGapPeaks(mildSpectrum, 'norm').length, 1);
  assert.equal(detectInGapPeaks(mildSpectrum, 'nA').length, 0);

  const noisyNaSpectrum = [
    makePt(-1.0, 1.0),
    makePt(-0.8, 1.0),
    makePt(-0.6, 1.0),
    makePt(-0.4, 1.3),
    makePt(-0.2, 1.0),
    makePt(0.0, 1.0),
    makePt(0.2, 1.0),
  ];
  assert.equal(detectInGapPeaks(noisyNaSpectrum, 'nA').length, 0);
});

test('computeMasterMaps masks shifted-out border strips using exact fovNm shifts', () => {
  const size = 32;
  const fovNm = 32; // 1 nm/px
  const makeFrame = (biasV: number, cumDxNm: number, val: number): AlignedBiasFrame => {
    const aligned = new Float32Array(size * size).fill(0.5);
    // Inject non-constant noise in the shifted-out right strip (x >= 26)
    for (let y = 0; y < size; y++) {
      for (let x = 26; x < size; x++) {
        aligned[y * size + x] = val + (x - 26) * 0.02;
      }
      // Also a real varying Gaussian defect inside the valid overlap at (12, 16)
      for (let x = 0; x < 24; x++) {
        const g = Math.exp(-((x - 12) ** 2 + (y - 16) ** 2) / (2 * 2.5 * 2.5));
        aligned[y * size + x] += (val - 0.5) * g;
      }
    }
    return {
      biasV,
      size,
      raw1: aligned,
      raw2: aligned,
      aligned,
      drift: {
        biasV,
        intraDxNm: 0,
        intraDyNm: 0,
        intraPeakQuality: 1,
        repeatNoiseStd: 0,
        cumDxNm,
        cumDyNm: 0,
        interConfidence: 1,
        interpolated: false,
        registrationSource: 'current',
      },
    };
  };
  // cumDxNm = +6 nm -> shiftX = -6 px -> valid x is [0, 25]
  const frames = [
    makeFrame(-1.0, 6, 0.2),
    makeFrame(-0.5, 6, 0.8),
    makeFrame(0.0, 6, 0.2),
    makeFrame(0.5, 6, 0.8),
  ];
  const maps = computeMasterMaps(frames, fovNm);
  assert.equal(maps.std[16 * size + 30], 0, 'shifted-out border pixel should be masked to 0');
  assert.ok(maps.std[16 * size + 12] > 0.5, 'valid interior varying pixel should remain prominent');
});
