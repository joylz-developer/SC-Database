import { createWorker } from 'tesseract.js';

export interface OcrSlotOption {
  id: string;
  label: string;
  statLabel: string;
}

export interface ModuleOcrResult {
  preId: string;
  prePct: string;
  sufId: string;
  sufPct: string;
  mainId: string;
  mainPct: string;
  rawText: string;
}

const normalizeWord = (s: string): string =>
  s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'`.,:;!?()\[\]{}—–\-+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const levenshtein = (a: string, b: string): number => {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
};

const findBestOptionMatch = (
  text: string,
  options: OcrSlotOption[]
): { option: OcrSlotOption; score: number } | null => {
  const cleanLine = normalizeWord(text);
  if (!cleanLine) return null;
  const words = cleanLine.split(' ').filter(w => w.length >= 3);
  if (words.length === 0) return null;

  let best: { option: OcrSlotOption; score: number } | null = null;

  for (const opt of options) {
    const target = normalizeWord(opt.label);
    if (!target) continue;

    // Exact substring match wins immediately
    if (cleanLine.includes(target)) {
      const score = 0;
      if (!best || score < best.score) best = { option: opt, score };
      continue;
    }

    const maxAllowed = Math.max(1, Math.floor(target.length * 0.32));
    for (const word of words) {
      if (Math.abs(word.length - target.length) > maxAllowed) continue;
      const dist = levenshtein(word, target);
      if (dist <= maxAllowed && (!best || dist < best.score)) {
        best = { option: opt, score: dist };
      }
    }
  }

  return best;
};

const extractQualityPercent = (line: string): string => {
  // Replace common OCR character slips in numbers
  const cleaned = line
    .replace(/[OoОо]/g, '0')
    .replace(/[lI|]/g, '1')
    .replace(/,/g, '.');

  // Prefer numbers explicitly followed by '%' (or OCR'd '°/o' / '9/o')
  const pctMatch = cleaned.match(/(\d{1,3}(?:\.\d{1,2})?)\s*%/);
  if (pctMatch) {
    const num = parseFloat(pctMatch[1]);
    if (Number.isFinite(num) && num >= 0 && num <= 165) {
      return String(Math.min(154.43, num));
    }
  }

  // Fallback: last standalone decimal/integer at the end of the line (not starting with + or -)
  const endMatch = cleaned.match(/(?:^|\s)(\d{1,3}(?:\.\d{1,2})?)\s*$/);
  if (endMatch) {
    const num = parseFloat(endMatch[1]);
    if (Number.isFinite(num) && num >= 0 && num <= 165) {
      return String(Math.min(154.43, num));
    }
  }

  return '';
};

const preprocessTooltipImage = async (dataUrl: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = img.width < 450 ? 3 : img.width < 800 ? 2 : 1.5;
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);

      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;

      // Stalcraft tooltips use colored/bright text on a very dark gray background.
      // Use max(R, G, B) so purple/blue/red/green/gold letters stay bright,
      // then boost contrast and invert to dark-on-white for optimal Tesseract accuracy.
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const maxCh = Math.max(r, g, b);
        // Smooth contrast ramp: background (~25-55) -> pure white, text (>95) -> dark black
        const norm = Math.max(0, Math.min(1, (maxCh - 58) / 115));
        const val = Math.round((1 - norm) * 255);
        d[i] = val;
        d[i + 1] = val;
        d[i + 2] = val;
      }

      ctx.putImageData(imgData, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Не удалось прочитать изображение'));
    img.src = dataUrl;
  });
};

export async function recognizeModuleScreenshot(
  dataUrl: string,
  prefixOptions: OcrSlotOption[],
  suffixOptions: OcrSlotOption[],
  mainOptions: OcrSlotOption[],
  onProgress?: (pct: number, status: string) => void
): Promise<ModuleOcrResult> {
  onProgress?.(5, 'Подготовка изображения...');
  const processedUrl = await preprocessTooltipImage(dataUrl);

  const worker = await createWorker('rus', 1, {
    logger: (m: any) => {
      if (m?.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.(20 + Math.round(m.progress * 75), 'Распознавание текста...');
      } else if (m?.status === 'loading language traineddata') {
        onProgress?.(10 + Math.round((m.progress || 0) * 10), 'Загрузка словаря...');
      }
    },
  });

  try {
    const { data } = await worker.recognize(processedUrl);
    const rawText = data.text || '';
    const lines = rawText
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);

    const result: ModuleOcrResult = {
      preId: '',
      prePct: '',
      sufId: '',
      sufPct: '',
      mainId: '',
      mainPct: '',
      rawText,
    };

    // Pass 1: Match attribute rows (usually lower lines containing the percentage)
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const pct = extractQualityPercent(line);
      if (!pct) continue;

      if (!result.preId) {
        const m = findBestOptionMatch(line, prefixOptions);
        if (m) {
          result.preId = m.option.id;
          result.prePct = pct;
          continue;
        }
      }
      if (!result.sufId) {
        const m = findBestOptionMatch(line, suffixOptions);
        if (m) {
          result.sufId = m.option.id;
          result.sufPct = pct;
          continue;
        }
      }
      if (!result.mainId) {
        const m = findBestOptionMatch(line, mainOptions);
        if (m) {
          result.mainId = m.option.id;
          result.mainPct = pct;
          continue;
        }
      }
    }

    // Pass 2: Fallback scan across ALL lines (e.g., tooltip header title) for any missing slot names
    for (const line of lines) {
      if (!result.preId) {
        const m = findBestOptionMatch(line, prefixOptions);
        if (m && m.score <= 1) result.preId = m.option.id;
      }
      if (!result.sufId) {
        const m = findBestOptionMatch(line, suffixOptions);
        if (m && m.score <= 1) result.sufId = m.option.id;
      }
      if (!result.mainId) {
        const m = findBestOptionMatch(line, mainOptions);
        if (m && m.score <= 1) result.mainId = m.option.id;
      }
    }

    onProgress?.(100, 'Готово');
    return result;
  } finally {
    await worker.terminate();
  }
}
