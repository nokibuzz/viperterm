/** The viper mini game: pure state, so it is easy to test. The page only draws it. */
export interface Point {
  x: number;
  y: number;
}
export type Dir = 'up' | 'down' | 'left' | 'right';
export interface SnakeGame {
  w: number;
  h: number;
  body: Point[];
  dir: Dir;
  next: Dir;
  food: Point;
  score: number;
  over: boolean;
}

const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const STEP: Record<Dir, Point> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

export function newGame(w = 28, h = 18, rand: () => number = Math.random): SnakeGame {
  const cy = Math.floor(h / 2);
  const body = [{ x: 6, y: cy }, { x: 5, y: cy }, { x: 4, y: cy }];
  return { w, h, body, dir: 'right', next: 'right', food: placeFood(w, h, body, rand), score: 0, over: false };
}

export function placeFood(w: number, h: number, body: Point[], rand: () => number): Point {
  const free: Point[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!body.some((b) => b.x === x && b.y === y)) free.push({ x, y });
  return free[Math.floor(rand() * free.length)] ?? { x: 0, y: 0 };
}

export function turn(g: SnakeGame, d: Dir): SnakeGame {
  return d === OPPOSITE[g.dir] ? g : { ...g, next: d };
}

export function step(g: SnakeGame, rand: () => number = Math.random): SnakeGame {
  if (g.over) return g;
  const dir = g.next;
  const head = { x: g.body[0].x + STEP[dir].x, y: g.body[0].y + STEP[dir].y };
  const eats = head.x === g.food.x && head.y === g.food.y;
  const rest = eats ? g.body : g.body.slice(0, -1);
  const hitWall = head.x < 0 || head.y < 0 || head.x >= g.w || head.y >= g.h;
  const hitSelf = rest.some((b) => b.x === head.x && b.y === head.y);
  if (hitWall || hitSelf) return { ...g, dir, over: true };
  const body = [head, ...rest];
  return { ...g, dir, body, score: g.score + (eats ? 1 : 0), food: eats ? placeFood(g.w, g.h, body, rand) : g.food };
}
