export interface SampleStockAsset {
  id: string;
  label: string;
  filename: string;
  categoryHint: string;
  notesHint: string;
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
}

export const SAMPLE_STOCK_ASSETS: SampleStockAsset[] = [
  {
    id: 'alpine-sunrise',
    label: 'Alpine Mountain Lake at Sunrise',
    filename: 'alpine_lake_sunrise_landscape.jpg',
    categoryHint: 'Landscapes',
    notesHint: 'Serene mountain reflection at golden hour dawn with pine silhouettes and copy space in sky.',
    draw: (ctx, w, h) => {
      // Sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.58);
      sky.addColorStop(0, '#1e1b4b');
      sky.addColorStop(0.45, '#7c2d12');
      sky.addColorStop(0.8, '#f97316');
      sky.addColorStop(1, '#fde047');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h * 0.58);

      // Sun disc
      ctx.beginPath();
      ctx.arc(w * 0.65, h * 0.42, 48, 0, Math.PI * 2);
      ctx.fillStyle = '#fef9c3';
      ctx.fill();

      // Distant mountain ridge
      ctx.beginPath();
      ctx.moveTo(0, h * 0.58);
      ctx.lineTo(w * 0.18, h * 0.32);
      ctx.lineTo(w * 0.38, h * 0.48);
      ctx.lineTo(w * 0.58, h * 0.24);
      ctx.lineTo(w * 0.78, h * 0.44);
      ctx.lineTo(w, h * 0.35);
      ctx.lineTo(w, h * 0.58);
      ctx.closePath();
      ctx.fillStyle = '#312e81';
      ctx.fill();

      // Foreground mountain range
      ctx.beginPath();
      ctx.moveTo(0, h * 0.58);
      ctx.lineTo(w * 0.28, h * 0.36);
      ctx.lineTo(w * 0.5, h * 0.52);
      ctx.lineTo(w * 0.82, h * 0.3);
      ctx.lineTo(w, h * 0.58);
      ctx.closePath();
      ctx.fillStyle = '#1e1b4b';
      ctx.fill();

      // Calm alpine lake water reflection
      const lake = ctx.createLinearGradient(0, h * 0.58, 0, h);
      lake.addColorStop(0, '#fb923c');
      lake.addColorStop(0.4, '#4338ca');
      lake.addColorStop(1, '#0f172a');
      ctx.fillStyle = lake;
      ctx.fillRect(0, h * 0.58, w, h * 0.42);

      // Shimmer lines on water
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const y = h * 0.61 + i * 16;
        const len = 70 - i * 3;
        ctx.beginPath();
        ctx.moveTo(w * 0.65 - len, y);
        ctx.lineTo(w * 0.65 + len, y);
        ctx.stroke();
      }
    },
  },
  {
    id: 'artisan-coffee',
    label: 'Ceramic Espresso Cup on Wooden Table',
    filename: 'artisan_espresso_ceramic_cup.jpg',
    categoryHint: 'Drinks',
    notesHint: 'Overhead studio shot of hot black coffee in handmade stoneware mug on warm oak table.',
    draw: (ctx, w, h) => {
      // Warm wooden table surface
      const wood = ctx.createLinearGradient(0, 0, w, h);
      wood.addColorStop(0, '#451a03');
      wood.addColorStop(0.5, '#78350f');
      wood.addColorStop(1, '#292524');
      ctx.fillStyle = wood;
      ctx.fillRect(0, 0, w, h);

      // Wood grain lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.lineWidth = 3;
      for (let y = 20; y < h; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.3, y - 12, w * 0.7, y + 12, w, y);
        ctx.stroke();
      }

      // Soft shadow under saucer
      ctx.beginPath();
      ctx.arc(w * 0.52, h * 0.53, 165, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fill();

      // Ceramic saucer
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, 160, 0, Math.PI * 2);
      ctx.fillStyle = '#e7e5e4';
      ctx.fill();

      // Cup handle
      ctx.fillStyle = '#d6d3d1';
      ctx.fillRect(w * 0.5 + 95, h * 0.5 - 18, 45, 36);

      // Ceramic mug rim
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, 112, 0, Math.PI * 2);
      ctx.fillStyle = '#f5f5f4';
      ctx.fill();

      // Dark espresso crema
      const crema = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, 98);
      crema.addColorStop(0, '#1c1917');
      crema.addColorStop(0.75, '#44403c');
      crema.addColorStop(1, '#b45309');
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, 98, 0, Math.PI * 2);
      ctx.fillStyle = crema;
      ctx.fill();
    },
  },
  {
    id: 'geometric-tech-vector',
    label: 'Abstract Geometric Network Illustration',
    filename: 'abstract_data_network_illustration.png',
    categoryHint: 'Technology',
    notesHint: 'Modern digital illustration of connected hexagonal nodes in deep navy, teal, and violet.',
    draw: (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#090d16');
      bg.addColorStop(0.5, '#1e1b4b');
      bg.addColorStop(1, '#042f2e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const nodes = [
        { x: w * 0.2, y: h * 0.3, r: 18, color: '#2dd4bf' },
        { x: w * 0.38, y: h * 0.22, r: 24, color: '#a855f7' },
        { x: w * 0.55, y: h * 0.45, r: 34, color: '#14b8a6' },
        { x: w * 0.75, y: h * 0.28, r: 22, color: '#8b5cf6' },
        { x: w * 0.3, y: h * 0.68, r: 26, color: '#38bdf8' },
        { x: w * 0.68, y: h * 0.72, r: 28, color: '#c084fc' },
        { x: w * 0.84, y: h * 0.55, r: 16, color: '#2dd4bf' },
      ];

      // Connecting lines
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.35)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          ctx.beginPath();
          ctx.moveTo(nodes[i].x, nodes[i].y);
          ctx.lineTo(nodes[j].x, nodes[j].y);
          ctx.stroke();
        }
      }

      // Draw nodes
      for (const n of nodes) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = n.color;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
    },
  },
];

export async function createSampleImageFile(
  sample: SampleStockAsset
): Promise<{ file: File; dataUrl: string; width: number; height: number }> {
  const width = 960;
  const height = 640;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    sample.draw(ctx, width, height);
  }
  const mimeType = sample.filename.endsWith('.png') ? 'image/png' : 'image/jpeg';
  const dataUrl = canvas.toDataURL(mimeType, 0.92);

  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const file = new File([blob], sample.filename, { type: mimeType });

  return { file, dataUrl, width, height };
}
