export class SpatialHash<T> {
  private readonly cells = new Map<string, T[]>();

  constructor(readonly cellSize: number) {}

  clear(): void {
    this.cells.clear();
  }

  insert(item: T, x: number, y: number): void {
    const key = this.key(Math.floor(x / this.cellSize), Math.floor(y / this.cellSize));
    const bucket = this.cells.get(key);
    if (bucket) bucket.push(item);
    else this.cells.set(key, [item]);
  }

  query(x: number, y: number, radius: number, maxResults = Number.POSITIVE_INFINITY): T[] {
    const minX = Math.floor((x - radius) / this.cellSize);
    const maxX = Math.floor((x + radius) / this.cellSize);
    const minY = Math.floor((y - radius) / this.cellSize);
    const maxY = Math.floor((y + radius) / this.cellSize);
    const result: T[] = [];
    for (let cx = minX; cx <= maxX; cx += 1) {
      for (let cy = minY; cy <= maxY; cy += 1) {
        const bucket = this.cells.get(this.key(cx, cy));
        if (bucket) {
          result.push(...bucket);
          if (result.length >= maxResults) return result.slice(0, maxResults);
        }
      }
    }
    return result;
  }

  private key(x: number, y: number): string {
    return `${x},${y}`;
  }
}
