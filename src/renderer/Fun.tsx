import { useEffect, useRef, useState } from 'react';
import { QUESTIONS, quizRound, TOPICS, type Question, type TopicId } from '../shared/quiz.js';
import { newGame, step, turn, type Dir, type SnakeGame } from '../shared/snake.js';

/** Canvas over the whole window that ignores the mouse, so the terminal keeps working underneath. */
function useOverlayCanvas(draw: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => void, fps = 30) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    let raf = 0;
    let last = 0;
    const resize = () => {
      c.width = window.innerWidth * devicePixelRatio;
      c.height = window.innerHeight * devicePixelRatio;
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < 1000 / fps) return;
      last = t;
      draw(ctx, window.innerWidth, window.innerHeight, t);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [draw, fps]);
  return ref;
}

/** /snow: flakes drift over the window. */
export function Snow() {
  const flakes = useRef(Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.6, s: 0.25 + Math.random() * 0.8, d: Math.random() * Math.PI * 2 })));
  const draw = useRef((ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const f of flakes.current) {
      f.y += (f.s * 1.6) / h;
      f.x += Math.sin(t / 1400 + f.d) * 0.0006;
      if (f.y > 1.02) {
        f.y = -0.02;
        f.x = Math.random();
      }
      ctx.beginPath();
      ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }).current;
  const ref = useOverlayCanvas(draw, 40);
  return <canvas ref={ref} className="fx-canvas" data-fx="snow" />;
}

/** /matrix: green glyphs rain over the window. */
export function MatrixRain() {
  const cols = useRef<number[]>([]);
  const draw = useRef((ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const size = 15;
    const n = Math.ceil(w / size);
    if (cols.current.length !== n) cols.current = Array.from({ length: n }, () => Math.random() * -50);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.font = `${size}px Menlo, monospace`;
    const glyphs = 'アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789$>_{}[]';
    cols.current.forEach((y, i) => {
      const ch = glyphs[Math.floor(Math.random() * glyphs.length)];
      ctx.fillStyle = Math.random() > 0.96 ? '#d6ffe0' : '#39ff6a';
      ctx.fillText(ch, i * size, y * size);
      cols.current[i] = y * size > h && Math.random() > 0.975 ? 0 : y + 1;
    });
  }).current;
  const ref = useOverlayCanvas(draw, 22);
  return <canvas ref={ref} className="fx-canvas matrix" data-fx="matrix" />;
}

const ROUND = 5;

/** /quiz: pick a topic (keys 1–9), then five interview-style questions (keys 1–4). Esc leaves. */
export function Quiz({ topic: initial, onClose }: { topic?: TopicId; onClose: () => void }) {
  const [topic, setTopic] = useState<TopicId | 'all' | undefined>(initial);
  const [round, setRound] = useState<Question[]>(() => (initial ? quizRound(ROUND, initial) : []));
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number>();
  const [score, setScore] = useState(0);
  const choosing = topic === undefined;
  const done = !choosing && i >= round.length;
  const q = round[i];
  const bestKey = `quiz-best-${topic ?? 'all'}`;
  const start = (t: TopicId | 'all') => {
    setTopic(t);
    setRound(quizRound(ROUND, t === 'all' ? undefined : t));
    setI(0);
    setScore(0);
    setPicked(undefined);
  };
  const pick = (n: number) => {
    if (picked !== undefined || !q) return;
    setPicked(n);
    if (n === q.answer) setScore((s) => s + 1);
  };
  const next = () => {
    setPicked(undefined);
    setI((x) => x + 1);
  };
  useEffect(() => {
    if (done && score > Number(localStorage.getItem(bestKey) ?? 0)) localStorage.setItem(bestKey, String(score));
  }, [done, score, bestKey]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') return onClose();
      if (choosing) {
        const n = Number(e.key);
        if (n === 1) start('all');
        else if (n >= 2 && n <= TOPICS.length + 1) start(TOPICS[n - 2].id);
        return;
      }
      if (done) {
        if (e.key === 'Enter') start(topic);
        else if (e.key.toLowerCase() === 't') setTopic(undefined);
        return;
      }
      if (/^[1-4]$/.test(e.key)) pick(Number(e.key) - 1);
      else if (e.key === 'Enter' && picked !== undefined) next();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });
  const topicName = topic === 'all' ? 'Mixed' : TOPICS.find((t) => t.id === topic)?.name;
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="fun-card quiz" onMouseDown={(e) => e.stopPropagation()} data-fun="quiz">
        <header>
          <span>🐍 Quiz{topicName ? ` · ${topicName}` : ''}</span>
          {!choosing && (
            <span className="muted">
              {done ? 'done' : `${i + 1}/${round.length}`} · score {score}
            </span>
          )}
        </header>
        {choosing ? (
          <div className="quiz-topics" data-quiz="topics">
            <p className="muted small">Interview-style questions. Pick a topic:</p>
            <button onClick={() => start('all')}>
              <kbd>1</kbd> Mixed <span className="muted small">every topic</span>
            </button>
            {TOPICS.map((t, n) => (
              <button key={t.id} onClick={() => start(t.id)}>
                <kbd>{n + 2}</kbd> {t.name}
                <span className="muted small">{QUESTIONS.filter((x) => x.topic === t.id).length} questions · best {localStorage.getItem(`quiz-best-${t.id}`) ?? '–'}/{ROUND}</span>
              </button>
            ))}
            <p className="muted small">From a shell: vt quiz java · vt quiz k8s · vt quiz react</p>
          </div>
        ) : done ? (
          <div className="quiz-done">
            <h2>
              {score}/{round.length}
            </h2>
            <p className="muted">{score === round.length ? 'Venomous. Every answer right.' : score >= 3 ? 'Sharp fangs.' : 'Shed your skin and try again.'}</p>
            <p className="muted small">Best: {localStorage.getItem(bestKey) ?? score}/{ROUND}</p>
            <div className="quiz-actions">
              <button onClick={() => start(topic)}>Another round (Enter)</button>
              <button onClick={() => setTopic(undefined)}>Topics (T)</button>
            </div>
          </div>
        ) : (
          <>
            <p className="quiz-q">{q.q}</p>
            <div className="quiz-options">
              {q.options.map((o, n) => (
                <button key={n} className={picked === undefined ? '' : n === q.answer ? 'right' : n === picked ? 'wrong' : 'dim'} onClick={() => pick(n)}>
                  <kbd>{n + 1}</kbd> {o}
                </button>
              ))}
            </div>
            {picked !== undefined && (
              <div className="quiz-why">
                <span>{picked === q.answer ? '✓ Right.' : '✗ Not quite.'}</span> {q.why}
                <button onClick={next}>Next (Enter)</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** /snake: the viper mini game. Arrows or WASD, Space to pause, Esc to leave. */
export function SnakeMini({ onClose }: { onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<SnakeGame>(newGame());
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const [paused, setPaused] = useState(false);
  const best = Number(localStorage.getItem('snake-best') ?? 0);
  const cell = 22;
  useEffect(() => {
    const keys: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      e.preventDefault();
      if (e.key === 'Escape') return onClose();
      if (e.key === ' ') return setPaused((p) => !p);
      if (e.key === 'Enter' && game.current.over) {
        game.current = newGame();
        setOver(false);
        setScore(0);
        return;
      }
      const d = keys[e.key];
      if (d) game.current = turn(game.current, d);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  useEffect(() => {
    if (paused) return;
    const h = setInterval(() => {
      const g = step(game.current);
      game.current = g;
      setScore(g.score);
      if (g.over) {
        setOver(true);
        if (g.score > best) localStorage.setItem('snake-best', String(g.score));
      }
      const ctx = canvas.current?.getContext('2d');
      if (!ctx) return;
      const css = getComputedStyle(document.documentElement);
      ctx.fillStyle = css.getPropertyValue('--bg') || '#0b100d';
      ctx.fillRect(0, 0, g.w * cell, g.h * cell);
      ctx.strokeStyle = 'rgba(61,220,132,0.06)';
      for (let x = 0; x <= g.w; x++) ctx.strokeRect(x * cell, 0, 0, g.h * cell);
      ctx.fillStyle = '#ff4d4d';
      ctx.beginPath();
      ctx.arc(g.food.x * cell + cell / 2, g.food.y * cell + cell / 2, cell / 2.8, 0, Math.PI * 2);
      ctx.fill();
      g.body.forEach((b, n) => {
        const k = 1 - n / (g.body.length + 4);
        ctx.fillStyle = n === 0 ? '#6ff0a6' : `rgba(61,220,132,${0.45 + 0.55 * k})`;
        const r = n === 0 ? 7 : 5;
        ctx.beginPath();
        ctx.roundRect(b.x * cell + 2, b.y * cell + 2, cell - 4, cell - 4, r);
        ctx.fill();
      });
      const head = g.body[0];
      ctx.fillStyle = '#04120a';
      ctx.fillRect(head.x * cell + 7, head.y * cell + 7, 3, 3);
      ctx.fillRect(head.x * cell + cell - 10, head.y * cell + 7, 3, 3);
    }, Math.max(60, 130 - score * 3));
    return () => clearInterval(h);
  }, [paused, score, best]);
  const g = game.current;
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="fun-card snake" onMouseDown={(e) => e.stopPropagation()} data-fun="snake">
        <header>
          <span>🐍 Viper</span>
          <span className="muted">
            score {score} · best {Math.max(best, score)} {paused ? '· paused' : ''}
          </span>
        </header>
        <canvas ref={canvas} width={g.w * cell} height={g.h * cell} />
        <p className="muted small">{over ? 'Bitten. Enter plays again, Esc leaves.' : 'Arrows or WASD · Space pauses · Esc leaves'}</p>
      </div>
    </div>
  );
}

const SPRINT = ['git log --oneline --graph -20', 'kubectl get pods -n staging -o wide', 'docker compose up -d --build', 'grep -rn "TODO" src | wc -l', 'curl -sI https://example.com | head -1', 'find . -name "*.log" -mtime +7 -delete', 'npm run test -- --watch=false', 'tar -czf backup.tgz ./data', 'ssh -L 5432:localhost:5432 db-bastion', 'jq ".items[].metadata.name" pods.json'];

/** Mini task: type a real-world command as fast as you can. */
export function TypeSprint({ onClose }: { onClose: () => void }) {
  const [target] = useState(() => SPRINT[Math.floor(Math.random() * SPRINT.length)]);
  const [text, setText] = useState('');
  const [start, setStart] = useState<number>();
  const [end, setEnd] = useState<number>();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  const seconds = start && end ? (end - start) / 1000 : undefined;
  const wpm = seconds ? Math.round(target.length / 5 / (seconds / 60)) : undefined;
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="fun-card sprint" onMouseDown={(e) => e.stopPropagation()} data-fun="sprint">
        <header>
          <span>⌨️ Type sprint</span>
          <span className="muted">{wpm ? `${wpm} wpm · ${seconds!.toFixed(1)}s` : 'type the command'}</span>
        </header>
        <p className="sprint-target">
          {target.split('').map((ch, i) => (
            <span key={i} className={i < text.length ? (text[i] === ch ? 'ok' : 'bad') : ''}>
              {ch}
            </span>
          ))}
        </p>
        <input
          ref={input}
          value={text}
          disabled={!!end}
          spellCheck={false}
          onKeyDown={(e) => e.key === 'Escape' && onClose()}
          onChange={(e) => {
            const v = e.target.value;
            if (!start) setStart(Date.now());
            setText(v);
            if (v === target) setEnd(Date.now());
          }}
        />
        {end && <button onClick={onClose}>Close</button>}
      </div>
    </div>
  );
}
