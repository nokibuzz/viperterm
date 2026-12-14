/** Quiz mode: short developer questions while a build runs. Original questions; `answer` is the index. */
export interface Question {
  q: string;
  options: string[];
  answer: number;
  why: string;
}

export const QUESTIONS: Question[] = [
  { q: 'Which command shows the commits on your branch that are not on main?', options: ['git log main..HEAD', 'git log HEAD..main', 'git diff main', 'git show main'], answer: 0, why: 'A..B lists commits reachable from B but not from A.' },
  { q: 'What does `git switch -c fix/login` do?', options: ['Deletes the branch', 'Creates and switches to the branch', 'Renames the current branch', 'Fetches the branch'], answer: 1, why: '-c creates the branch first.' },
  { q: 'Which git command undoes your last commit but keeps the changes staged?', options: ['git reset --hard HEAD~1', 'git revert HEAD', 'git reset --soft HEAD~1', 'git checkout HEAD~1'], answer: 2, why: '--soft moves HEAD and keeps the index.' },
  { q: 'What does `git stash pop` do?', options: ['Deletes all stashes', 'Applies the latest stash and removes it', 'Shows the stash list', 'Creates a new stash'], answer: 1, why: 'pop = apply + drop.' },
  { q: 'In a shell, what does `$?` hold?', options: ['The PID of the shell', 'The exit code of the last command', 'The number of arguments', 'The last argument'], answer: 1, why: '0 means success.' },
  { q: 'Which redirect sends both stdout and stderr to a file in bash and zsh?', options: ['> file 2>&1', '2> file 1>&2', '| tee file', '< file'], answer: 0, why: 'First stdout to the file, then stderr to where stdout points.' },
  { q: 'What does `set -e` do in a bash script?', options: ['Prints each command', 'Exits on the first failing command', 'Exports all variables', 'Enables globbing'], answer: 1, why: 'Use -x to print commands.' },
  { q: 'Which command finds the process listening on port 8080 on macOS?', options: ['lsof -i :8080', 'ps 8080', 'netstat -p 8080', 'kill -l 8080'], answer: 0, why: 'lsof lists open files, sockets included.' },
  { q: 'What does `chmod 600 file` allow?', options: ['Everyone reads', 'Owner reads and writes, nobody else', 'Owner executes only', 'Group writes'], answer: 1, why: '6 = read + write for the owner, 0 for group and others.' },
  { q: 'Which HTTP status means "you are not signed in"?', options: ['403', '404', '401', '409'], answer: 2, why: '401 asks for authentication; 403 means signed in but not allowed.' },
  { q: 'Which HTTP method is meant to be idempotent?', options: ['POST', 'PUT', 'PATCH (always)', 'CONNECT'], answer: 1, why: 'PUT with the same body twice leaves the same state.' },
  { q: 'What does HTTP 503 usually mean?', options: ['Bad request', 'Service unavailable or overloaded', 'Moved permanently', 'Not modified'], answer: 1, why: 'Often during a deploy or under load.' },
  { q: 'Which header tells a browser it may cache a response for one hour?', options: ['Cache-Control: max-age=3600', 'Expires: 1h', 'ETag: 3600', 'Age: 3600'], answer: 0, why: 'max-age is in seconds.' },
  { q: 'In Kubernetes, which object keeps a set number of pod replicas running?', options: ['Service', 'ConfigMap', 'Deployment (via a ReplicaSet)', 'Ingress'], answer: 2, why: 'A Deployment manages ReplicaSets.' },
  { q: 'Which command shows why a pod is stuck in Pending?', options: ['kubectl logs pod', 'kubectl describe pod', 'kubectl top pod', 'kubectl exec pod'], answer: 1, why: 'Events at the bottom of describe show scheduling problems.' },
  { q: 'What does a readiness probe failure do?', options: ['Restarts the container', 'Removes the pod from Service endpoints', 'Deletes the Deployment', 'Nothing'], answer: 1, why: 'A liveness probe failure restarts the container.' },
  { q: 'Which SQL clause filters groups after GROUP BY?', options: ['WHERE', 'HAVING', 'ORDER BY', 'LIMIT'], answer: 1, why: 'WHERE filters rows before grouping.' },
  { q: 'Which index type does PostgreSQL use by default?', options: ['Hash', 'GIN', 'B-tree', 'BRIN'], answer: 2, why: 'B-tree supports equality and ranges.' },
  { q: 'What does `EXPLAIN ANALYZE` do in PostgreSQL?', options: ['Shows the plan only', 'Runs the query and shows the real plan and timings', 'Rebuilds statistics', 'Locks the table'], answer: 1, why: 'It really runs the query: careful with writes.' },
  { q: 'In Kafka, what decides the order guarantee?', options: ['The topic', 'The partition', 'The consumer group', 'The broker'], answer: 1, why: 'Order is kept within one partition.' },
  { q: 'Which Spring annotation makes a method run in a transaction?', options: ['@Async', '@Transactional', '@Cacheable', '@Scheduled'], answer: 1, why: 'Calls from the same class bypass the proxy.' },
  { q: 'Why can a self-call to a @Transactional method skip the transaction?', options: ['Java bug', 'The call does not go through the Spring proxy', 'Transactions are off by default', 'It only works on interfaces'], answer: 1, why: 'Proxy-based AOP only sees calls from outside.' },
  { q: 'In JavaScript, what is `typeof null`?', options: ['"null"', '"undefined"', '"object"', '"number"'], answer: 2, why: 'A historical quirk.' },
  { q: 'Which React hook runs code after render to sync with the outside world?', options: ['useMemo', 'useEffect', 'useRef', 'useId'], answer: 1, why: 'useLayoutEffect runs before paint.' },
  { q: 'What does `Promise.allSettled` return when one promise rejects?', options: ['It rejects at once', 'All results, each with status fulfilled or rejected', 'Only the fulfilled ones', 'undefined'], answer: 1, why: 'Promise.all rejects on the first failure.' },
  { q: 'Which TypeScript type means "could be anything, check before use"?', options: ['any', 'unknown', 'never', 'object'], answer: 1, why: 'unknown forces a check; any turns checks off.' },
  { q: 'What does OSC 133 do in a terminal?', options: ['Sets colors', 'Marks prompts and commands', 'Plays a sound', 'Opens a URL'], answer: 1, why: 'ViperTerm uses it for command marks and jumps.' },
  { q: 'Which signal does Ctrl+C send?', options: ['SIGKILL', 'SIGTERM', 'SIGINT', 'SIGHUP'], answer: 2, why: 'Exit code 130 = 128 + 2 (SIGINT).' },
  { q: 'Which command shows disk usage per folder, human readable, one level deep?', options: ['df -h', 'du -h -d 1', 'ls -lh', 'stat -h'], answer: 1, why: 'df shows free space per disk.' },
  { q: 'What does `curl -I url` do?', options: ['Downloads the body', 'Sends a HEAD request and shows headers', 'Ignores TLS errors', 'Follows redirects'], answer: 1, why: '-k ignores TLS errors; -L follows redirects.' },
  { q: 'Which JWT part should never hold secrets, because anyone can read it?', options: ['Header and payload', 'Only the signature', 'None, all of it is encrypted', 'The algorithm'], answer: 0, why: 'They are only base64url-encoded, not encrypted.' },
  { q: 'What does a 95th percentile latency of 300 ms mean?', options: ['Average is 300 ms', '95% of requests took 300 ms or less', '5% took 300 ms', 'Maximum is 300 ms'], answer: 1, why: 'p95 hides the slowest 5%.' },
];

/** A shuffled round of `n` questions (deterministic for a given seed, so tests are stable). */
export function quizRound(n: number, seed = Date.now()): Question[] {
  let x = seed % 2147483647 || 1;
  const rand = () => (x = (x * 48271) % 2147483647) / 2147483647;
  const pool = [...QUESTIONS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(n, pool.length));
}
