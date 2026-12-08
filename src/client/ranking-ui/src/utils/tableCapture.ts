// Dibuja la tabla de resultados en una imagen PNG, sin la columna de acciones.
export interface CaptureCell { text: string; color?: string; }

export function downloadTableCapture(title: string, subtitle: string, headers: string[], rows: CaptureCell[][]): void {
  const scale = 2, pad = 24, titleHeight = 66, headHeight = 46, rowHeight = 40;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const font = (size: number, weight = 400) => `${weight} ${size}px "Segoe UI", Arial, sans-serif`;
  const widths = headers.map((header, column) => {
    ctx.font = font(12, 700);
    const headWidth = ctx.measureText(header.toUpperCase()).width;
    ctx.font = font(15, 700);
    return Math.ceil(Math.max(headWidth, ...rows.map((row) => ctx.measureText(row[column].text).width))) + 28;
  });
  const tableWidth = widths.reduce((sum, w) => sum + w, 0);
  const width = Math.max(tableWidth, 640) + pad * 2;
  // Si la tabla es angosta, el espacio sobrante se reparte entre las columnas.
  const extra = (width - pad * 2 - tableWidth) / widths.length;
  const height = pad * 2 + titleHeight + headHeight + rows.length * rowHeight;
  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#0b1222';
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = font(20, 800);
  ctx.fillText(title, width / 2, pad + 14);
  ctx.fillStyle = '#67e8f9';
  ctx.font = font(13);
  ctx.fillText(subtitle, width / 2, pad + 40);

  const drawRow = (cells: CaptureCell[], y: number, rowSize: number, isHead: boolean) => {
    let x = pad;
    cells.forEach((cell, column) => {
      const w = widths[column] + extra;
      const left = column === 1;
      ctx.textAlign = left ? 'left' : 'center';
      ctx.fillStyle = cell.color || (isHead ? '#94a3b8' : '#e2e8f0');
      ctx.font = isHead ? font(12, 700) : font(15, column === 1 || cell.color ? 700 : 400);
      ctx.fillText(isHead ? cell.text.toUpperCase() : cell.text, left ? x + 14 : x + w / 2, y + rowSize / 2);
      x += w;
    });
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(pad, y + rowSize - 1, width - pad * 2, 1);
  };

  let y = pad + titleHeight;
  ctx.fillStyle = '#0f1b33';
  ctx.fillRect(pad, y, width - pad * 2, headHeight);
  drawRow(headers.map((text) => ({ text })), y, headHeight, true);
  y += headHeight;
  rows.forEach((row, index) => {
    ctx.fillStyle = index % 2 ? '#0f172a' : '#111c32';
    ctx.fillRect(pad, y, width - pad * 2, rowHeight);
    drawRow(row, y, rowHeight, false);
    y += rowHeight;
  });

  canvas.toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `Resultados_${`${title}_${subtitle.split(' · ')[0]}`.replace(/[^\p{L}\p{N}-]+/gu, '_')}.png`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }, 'image/png');
}
