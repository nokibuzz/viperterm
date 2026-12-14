/**
 * Quiz mode: interview-style developer questions, by topic. Original questions.
 * Each entry is [question, right answer, wrong, wrong, wrong, why]; options are shuffled per round.
 */
export const TOPICS = [
  { id: 'java', name: 'Java', aliases: ['jvm'] },
  { id: 'spring', name: 'Spring Boot', aliases: ['boot', 'jpa'] },
  { id: 'react', name: 'React', aliases: [] },
  { id: 'typescript', name: 'JavaScript & TypeScript', aliases: ['ts', 'js', 'javascript', 'node'] },
  { id: 'devops', name: 'DevOps & Kubernetes', aliases: ['k8s', 'kubernetes', 'docker', 'ops'] },
  { id: 'databases', name: 'Databases & SQL', aliases: ['sql', 'db', 'postgres'] },
  { id: 'design', name: 'System design & HTTP', aliases: ['system', 'http', 'architecture', 'kafka'] },
  { id: 'git', name: 'Git & shell', aliases: ['shell', 'bash', 'zsh', 'terminal'] },
] as const;

export type TopicId = (typeof TOPICS)[number]['id'];

export interface Question {
  topic: TopicId;
  q: string;
  options: string[];
  answer: number;
  why: string;
}

type Entry = [q: string, right: string, w1: string, w2: string, w3: string, why: string];

const BANK: Record<TopicId, Entry[]> = {
  java: [
    ['You override equals() but not hashCode(). What breaks?', 'Equal keys can land in different HashMap buckets, so lookups miss', 'Nothing: HashMap only calls equals()', 'The class no longer compiles', 'put() throws at runtime', 'Equal objects must have equal hash codes. HashMap picks the bucket by hashCode first.'],
    ['What is the difference between == and equals() for two Strings?', '== compares references, equals() compares content', '== compares content, equals() compares references', 'There is none for String', 'equals() is faster because it compares references', 'Interned literals can make == look right by accident.'],
    ['Which map keeps insertion order and still has O(1) lookups?', 'LinkedHashMap', 'TreeMap', 'HashMap', 'Hashtable', 'TreeMap sorts by key in O(log n); HashMap has no order.'],
    ['What does volatile guarantee?', 'Writes are visible to other threads and are not reordered around it', 'count++ becomes atomic', 'Only one thread can enter at a time', 'The field is never garbage collected', 'count++ on a volatile is still a race; use AtomicInteger.'],
    ['Which statement about records is true?', 'They get equals, hashCode and toString from their components', 'They are mutable by default', 'They can extend another class', 'They cannot have methods', 'Records are final, extend java.lang.Record and may have methods and compact constructors.'],
    ['Which exception is unchecked?', 'IllegalArgumentException', 'IOException', 'SQLException', 'InterruptedException', 'Subclasses of RuntimeException are unchecked.'],
    ['You call a terminal operation twice on the same Stream. What happens?', 'IllegalStateException: the stream was already used', 'It runs twice', 'The second call returns a cached result', 'The second call returns an empty result', 'A Stream is single-use. Create a new one from the source.'],
    ['Difference between orElse(load()) and orElseGet(() -> load())?', 'orElse always calls load(); orElseGet only when the Optional is empty', 'None', 'orElseGet always calls load()', 'orElse throws when the Optional is empty', 'Arguments are evaluated before the call; the supplier is lazy.'],
    ['Where do Java 21 virtual threads help most?', 'Many blocking I/O tasks, such as one thread per request', 'CPU-heavy number crunching', 'Replacing every synchronized block', 'GPU work', 'Blocking a virtual thread is cheap; CPU-bound work still needs cores.'],
    ['What usually causes a memory leak in Java?', 'Objects that stay referenced, such as a static map that only grows', 'Forgetting to call free()', 'Too many local variables', 'Using final fields', 'The GC frees only unreachable objects.'],
    ['When do you get ConcurrentModificationException?', 'You remove from a list inside a for-each loop over it', 'Two threads read the same list', 'You sort a list', 'You copy an array', 'Use Iterator.remove() or removeIf().'],
    ['Why use StringBuilder in a loop?', 'String is immutable, so each + creates a new object', 'StringBuilder is thread-safe', 'String cannot hold more than 64 KB', '+ is not allowed in loops', 'StringBuffer is the synchronized, slower variant.'],
    ['What does final on a List field guarantee?', 'The field cannot point to another list; the contents can still change', 'The contents cannot change', 'The list is thread-safe', 'The list is copied on every read', 'Use List.of() or Collections.unmodifiableList() for fixed contents.'],
    ['thenApply vs thenCompose on CompletableFuture?', 'thenCompose flattens a function that returns another CompletableFuture', 'They are the same', 'thenApply always runs on a new thread', 'thenCompose blocks the caller', 'Like map vs flatMap.'],
    ['Which garbage collector is the default on a modern server JDK?', 'G1', 'Serial', 'CMS', 'Epsilon', 'G1 has been the default since JDK 9; CMS was removed in JDK 14.'],
    ['What does a sealed interface give you?', 'Only the listed classes may implement it, so a switch can be exhaustive', 'It cannot have methods', 'It is serializable', 'Its implementations are thread-safe', 'permits lists the allowed subtypes.'],
  ],
  spring: [
    ['Why can a self-call to a @Transactional method skip the transaction?', 'The call does not go through the Spring proxy', 'Transactions are off by default', 'It only works on interfaces', 'It is a JVM bug', 'Proxy-based AOP only sees calls that come from outside the bean.'],
    ['By default, which exceptions make @Transactional roll back?', 'Unchecked exceptions and errors, not checked exceptions', 'Every exception', 'Only SQLException', 'None: you must call rollback()', 'Use rollbackFor = Exception.class for checked ones.'],
    ['Why is constructor injection preferred?', 'Dependencies are final and required, and the class is easy to test without Spring', 'It is faster at runtime', 'Field injection no longer works', 'It enables lazy loading', 'A missing dependency fails at startup, not later.'],
    ['What is the default bean scope?', 'singleton', 'prototype', 'request', 'session', 'One instance per application context.'],
    ['What is the N+1 problem in JPA?', 'One extra query per row to load a lazy relation', 'Too many indexes on one table', 'A deadlock between two transactions', 'A missing transaction boundary', 'Fix with JOIN FETCH, @EntityGraph or batch fetching.'],
    ['When do you get LazyInitializationException?', 'A lazy relation is read after the session has closed', 'A bean is created too late', 'Two beans depend on each other', '@Lazy is missing', 'Load what you need inside the transaction, or use a fetch join.'],
    ['What does spring.jpa.open-in-view=true (the default) do?', 'Keeps the persistence context open for the whole web request', 'Opens the H2 console', 'Logs every SQL statement', 'Enables the second-level cache', 'Lazy loading works in views, but a connection is held longer. Spring Boot warns about it.'],
    ['Which Actuator endpoints fit Kubernetes probes?', '/actuator/health/liveness and /actuator/health/readiness', '/actuator/env', '/actuator/beans', '/actuator/mappings', 'Probe groups are on by default when Boot detects Kubernetes.'],
    ['@RestController is the same as…', '@Controller plus @ResponseBody', '@Service plus @RequestMapping', '@Component with a web server', '@Controller that only handles GET', 'Return values are written to the response body.'],
    ['How do you validate a JSON request body?', '@Valid or @Validated on the @RequestBody parameter', '@NotNull on the controller method', 'It runs automatically on every object', 'Call validate() in the constructor', 'Without @Valid, the constraint annotations are not checked.'],
    ['How does Spring Boot auto-configuration decide what to create?', 'Conditions such as @ConditionalOnClass and @ConditionalOnMissingBean', 'It scans every class on the classpath and creates all of them', 'Only from application.properties', 'At random, in classpath order', 'Your own bean usually wins because of @ConditionalOnMissingBean.'],
    ['Where do you map exceptions to HTTP responses for all controllers?', '@ControllerAdvice with @ExceptionHandler methods', '@Transactional on the controller', 'A try/catch in main()', 'A filter that catches Throwable', 'ProblemDetail gives RFC 9457 error bodies.'],
    ['What does Propagation.REQUIRES_NEW do?', 'Suspends the current transaction and starts a new one', 'Joins the current transaction', 'Runs without a transaction', 'Fails if a transaction exists', 'Useful for audit logs that must survive a rollback.'],
    ['Two beans need each other through their constructors. What happens?', 'Startup fails with a circular reference error', 'It works', 'Spring picks one at random', 'Only a warning is logged', 'Spring Boot 2.6+ forbids circular references by default.'],
    ['Which property activates a profile?', 'spring.profiles.active', 'spring.profile', 'server.profile', 'spring.config.name', 'Also settable as SPRING_PROFILES_ACTIVE.'],
  ],
  react: [
    ['Which hook runs code after render to sync with the outside world?', 'useEffect', 'useMemo', 'useRef', 'useId', 'useLayoutEffect runs before paint.'],
    ['Why do list items need stable keys?', 'So React can match items between renders; index keys break on reorder', 'For CSS selectors', 'JSX does not compile without them', 'For SEO', 'Wrong keys keep the state of the wrong row.'],
    ['What makes a component re-render?', 'Its state changes, its parent re-renders, or a context it reads changes', 'Only a change of props', 'Only a page refresh', 'Only setState in a class', 'Props equality matters only with React.memo.'],
    ['What is useMemo for?', 'Caching a computed value until its dependencies change', 'Keeping a DOM node', 'Running code after paint', 'Fetching data', 'It is an optimization, not a guarantee.'],
    ['What is useCallback for?', 'Keeping a function identity stable, so memoized children do not re-render', 'Calling the server back', 'Making a function async', 'Replacing useEffect', 'It is useMemo for functions.'],
    ['setCount(count + 1) twice in one click handler gives…', '+1, because both calls read the same count', '+2', 'An error', 'An infinite loop', 'Use setCount(c => c + 1) to build on the previous value.'],
    ['What does useRef hold?', 'A mutable value that survives renders without causing one', 'State that re-renders on change', 'Only DOM nodes', 'A copy of props', 'Changing ref.current does not re-render.'],
    ['What is a controlled input?', 'Its value comes from React state and onChange updates that state', 'The DOM keeps the value and you read it with a ref', 'An input with validation', 'An input inside a form element', 'The ref version is called uncontrolled.'],
    ['What does StrictMode do in development?', 'Runs effects twice (mount, unmount, mount) to reveal missing cleanup', 'Disables hooks', 'Speeds up production builds', 'Turns warnings into errors', 'It does nothing in production.'],
    ['When does an effect cleanup run?', 'Before the effect runs again, and on unmount', 'Only on unmount', 'Never', 'Before the first render', 'Return a function from useEffect to clean up.'],
    ['Two fetches race in useEffect and the old one wins. Fix?', 'Ignore or abort the old request in the cleanup', 'Make the useEffect callback async', 'Add more dependencies', 'Move the fetch into useMemo', 'An AbortController or an ignore flag both work.'],
    ['What is the main cost of a frequently changing Context value?', 'Every consumer re-renders when the value changes', 'Context cannot hold objects', 'It only works with class components', 'It makes renders async', 'Split contexts or memoize the value.'],
    ['What does React.memo do?', 'Skips a re-render when the props are shallowly equal', 'Caches API responses', 'Memoizes state', 'Deep-compares props', 'New object or function props on every render defeat it.'],
    ['Two siblings need the same state. Where does it go?', 'In their closest common parent', 'In localStorage', 'In a global variable', 'In a ref on each sibling', 'This is called lifting state up.'],
    ['What is special about React Server Components?', 'They render on the server and send no JavaScript of their own to the browser', 'They run in a web worker', 'They are class components', 'They need useEffect to load data', 'They cannot use state or effects.'],
  ],
  typescript: [
    ['What is typeof null in JavaScript?', '"object"', '"null"', '"undefined"', '"number"', 'A historical quirk.'],
    ['What does Promise.allSettled return when one promise rejects?', 'Every result, each marked fulfilled or rejected', 'It rejects at once', 'Only the fulfilled values', 'undefined', 'Promise.all rejects on the first failure.'],
    ['Which TypeScript type means "anything, but check before use"?', 'unknown', 'any', 'never', 'object', 'any turns checks off; unknown forces a check.'],
    ['What does === do that == does not?', 'It compares without type coercion', 'It compares objects by content', 'It is faster but otherwise identical', 'It also compares prototypes', '"0" == 0 is true; "0" === 0 is false.'],
    ['setTimeout(f, 0) and Promise.resolve().then(g) are scheduled together. Which runs first?', 'g, because promise callbacks are microtasks', 'f, because it was scheduled first', 'They run at the same time', 'It depends on the browser', 'Microtasks run before the next task.'],
    ['const user = {}; user.name = "Ana"; What happens?', 'It works: const blocks reassignment, not mutation', 'TypeError', 'SyntaxError', 'The property is silently ignored', 'Use Object.freeze to block mutation.'],
    ['Where does an arrow function get this?', 'From the surrounding scope', 'From the object it is called on', 'Always from window or globalThis', 'From its first argument', 'That is why arrow functions suit callbacks.'],
    ['for (var i = 0; i < 3; i++) setTimeout(() => console.log(i)) prints…', '3 3 3', '0 1 2', '0 0 0', 'undefined three times', 'var is function-scoped; let creates a new binding per iteration.'],
    ["['1', '2', '3'].map(parseInt) returns…", '[1, NaN, NaN]', '[1, 2, 3]', '[NaN, NaN, NaN]', '["1", "2", "3"]', 'map passes the index as the second argument, and parseInt reads it as the radix.'],
    ['When does a ?? b return b?', 'Only when a is null or undefined', 'When a is any falsy value', 'When a is an empty string', 'Never for numbers', '|| also falls back on 0 and "".'],
    ['What is the never type for?', 'Values that cannot occur, such as an exhaustive switch default', 'Optional properties', 'Functions that return undefined', 'Any value', 'Assigning to never fails when a case is missing.'],
    ['What makes a discriminated union work?', 'A shared literal field, such as kind, that TypeScript can narrow on', 'A class hierarchy', 'The instanceof operator only', 'A default export', "if (s.kind === 'circle') narrows s."],
    ['What can an interface do that a type alias cannot?', 'Merge with another declaration of the same name', 'Describe a union', 'Describe a function', 'Use generics', 'Libraries use this to extend global types.'],
    ['What does Partial<T> do?', 'Makes every property of T optional', 'Makes every property readonly', 'Removes all methods', 'Picks the first property', 'Required<T> is the opposite.'],
    ['What does as const do?', 'Makes the value readonly and narrows it to literal types', 'Casts to any', 'Freezes the object at runtime', 'Declares a const variable', 'It only affects types; use Object.freeze at runtime.'],
  ],
  devops: [
    ['Which Kubernetes object keeps a set number of pod replicas running?', 'Deployment (through a ReplicaSet)', 'Service', 'ConfigMap', 'Ingress', 'A Deployment manages ReplicaSets.'],
    ['A pod is stuck in Pending. First command?', 'kubectl describe pod', 'kubectl logs pod', 'kubectl top pod', 'kubectl exec pod', 'The events at the bottom show scheduling problems.'],
    ['What happens when a readiness probe fails?', 'The pod is removed from the Service endpoints', 'The container restarts', 'The Deployment is deleted', 'Nothing', 'A liveness probe failure restarts the container.'],
    ['A pod is in CrashLoopBackOff. Where do you look first?', 'kubectl logs --previous for the crashed container', 'kubectl get nodes', 'The Ingress controller logs', 'kubectl rollout status', 'The current container may not have logged anything yet.'],
    ['Status OOMKilled means…', 'The container went over its memory limit', 'The node ran out of disk', 'The image is too large', 'The liveness probe timed out', 'Raise the limit or fix the leak; check the JVM heap settings.'],
    ['Requests vs limits?', 'Requests are used for scheduling; limits are the hard cap', 'They are the same', 'Limits are used for scheduling', 'Requests are only for CPU', 'Over the CPU limit you are throttled; over the memory limit you are killed.'],
    ['How do you keep Docker builds fast when only source code changes?', 'Copy the dependency files and install before copying the source', 'Use the latest tag', 'Put everything in one RUN line', 'Disable the build cache', 'The install layer stays cached until the dependency files change.'],
    ['Why use a multi-stage Dockerfile?', 'Build in one stage and copy only the artifact into a small runtime image', 'To run two containers at once', 'To build for two architectures', 'To skip tests', 'Compilers and caches stay out of the final image.'],
    ['Is a Kubernetes Secret encrypted by default?', 'No, it is only base64-encoded unless encryption at rest is enabled', 'Yes, always with AES', 'Yes, but only in etcd backups', 'Only in Namespaces named secure', 'Also limit who can read Secrets with RBAC.'],
    ['Rolling update with maxUnavailable: 0 and maxSurge: 1 means…', 'A new pod starts before an old one stops, so capacity never drops', 'All pods restart at once', 'Only one pod ever runs', 'The update pauses after one pod', 'It needs room for one extra pod.'],
    ['What is a canary release?', 'A small share of traffic goes to the new version first', 'Two full environments switched at once', 'A release on Friday evening', 'A release without tests', 'Blue-green switches all traffic at once.'],
    ['What does GitOps with Argo CD mean?', 'Git is the source of truth and a controller syncs the cluster to it', 'Developers run kubectl from CI', 'Git hooks deploy on every commit', 'Argo CD builds Docker images', 'Drift from Git shows as OutOfSync.'],
    ['How do you roll back a bad Deployment quickly?', 'kubectl rollout undo deployment/<name>', 'kubectl delete pods --all', 'kubectl scale --replicas=0', 'Edit the pod spec by hand', 'It returns to the previous ReplicaSet revision.'],
    ['What are the four golden signals?', 'Latency, traffic, errors, saturation', 'CPU, memory, disk, network', 'Uptime, deploys, tickets, cost', 'Logs, metrics, traces, alerts', 'From the Google SRE book.'],
    ['ImagePullBackOff usually means…', 'A wrong image name or tag, or missing registry credentials', 'The container crashed', 'The node is full', 'The probe failed', 'Check the events in kubectl describe pod.'],
  ],
  databases: [
    ['Which SQL clause filters groups after GROUP BY?', 'HAVING', 'WHERE', 'ORDER BY', 'LIMIT', 'WHERE filters rows before grouping.'],
    ['Which index type does PostgreSQL create by default?', 'B-tree', 'Hash', 'GIN', 'BRIN', 'B-tree supports equality and ranges.'],
    ['What does EXPLAIN ANALYZE do?', 'Runs the query and shows the real plan with timings', 'Shows the estimated plan only', 'Rebuilds statistics', 'Locks the table', 'It really runs the query, so be careful with writes.'],
    ['What is the default isolation level in PostgreSQL?', 'Read Committed', 'Serializable', 'Repeatable Read', 'Read Uncommitted', 'Each statement sees data committed before it started.'],
    ['You have an index on (a, b). Which filter uses it well?', 'WHERE a = ?', 'WHERE b = ?', 'WHERE a + b = ?', 'WHERE lower(b) = ?', 'A composite index works from its leftmost column.'],
    ['LEFT JOIN vs INNER JOIN?', 'LEFT JOIN keeps every left row and fills NULLs where nothing matches', 'They return the same rows', 'LEFT JOIN removes NULLs', 'INNER JOIN keeps all rows of both tables', 'INNER JOIN keeps only matches.'],
    ['What does WHERE col = NULL return?', 'No rows: use IS NULL', 'The rows where col is NULL', 'An error', 'All rows', 'Any comparison with NULL is unknown.'],
    ['How does optimistic locking work?', 'A version column; the update fails if the row changed since you read it', 'It locks the row on read', 'It locks the whole table', 'It retries forever', 'JPA does this with @Version.'],
    ['Two transactions wait for each other forever. How do you prevent this?', 'Lock rows in the same order everywhere and keep transactions short', 'Add more indexes', 'Use SELECT *', 'Increase the connection pool', 'The database detects a deadlock and aborts one transaction.'],
    ['What is the safest defense against SQL injection?', 'Parameterized queries', 'Escaping quotes by hand', 'Hiding error messages', 'Using POST instead of GET', 'The driver sends the values apart from the SQL.'],
    ['COUNT(*) vs COUNT(email)?', 'COUNT(email) skips rows where email is NULL', 'They are always equal', 'COUNT(*) skips NULLs', 'COUNT(email) counts distinct values', 'Use COUNT(DISTINCT email) for distinct.'],
    ['How do you get the latest order per customer in SQL?', 'ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC) = 1', 'GROUP BY customer_id with SELECT *', 'ORDER BY created_at LIMIT 1', 'DISTINCT customer_id', 'PostgreSQL also has DISTINCT ON.'],
    ['Requests hang and then fail getting a connection. Likely cause?', 'The connection pool is exhausted, often by long transactions or leaks', 'The database is out of disk', 'Too many indexes', 'A slow DNS server', 'HikariCP reports a connection timeout.'],
    ['Why not index every column?', 'Every index slows writes and uses space', 'Indexes slow reads', 'PostgreSQL allows only one index per table', 'Indexes lock the table', 'Index what your queries filter and join on.'],
    ['What does the I in ACID stand for?', 'Isolation', 'Integrity', 'Indexing', 'Idempotency', 'Concurrent transactions do not see each other half-done.'],
  ],
  design: [
    ['Which HTTP status means "you are not signed in"?', '401', '403', '404', '409', '401 asks for authentication; 403 means signed in but not allowed.'],
    ['Which HTTP method is meant to be idempotent?', 'PUT', 'POST', 'PATCH (always)', 'CONNECT', 'PUT with the same body twice leaves the same state.'],
    ['What does HTTP 503 usually mean?', 'The service is unavailable or overloaded', 'Bad request', 'Moved permanently', 'Not modified', 'Often during a deploy or under load.'],
    ['Which header lets a browser cache a response for one hour?', 'Cache-Control: max-age=3600', 'Expires: 1h', 'ETag: 3600', 'Age: 3600', 'max-age is in seconds.'],
    ['Which JWT parts can anyone read?', 'The header and the payload', 'Only the signature', 'None: a JWT is encrypted', 'Only the algorithm', 'They are base64url-encoded, not encrypted.'],
    ['What does a p95 latency of 300 ms mean?', '95% of requests took 300 ms or less', 'The average is 300 ms', '5% took exactly 300 ms', 'The maximum is 300 ms', 'p95 hides the slowest 5%.'],
    ['In Kafka, where is message order guaranteed?', 'Within one partition', 'Across the whole topic', 'Within a consumer group', 'Within a broker', 'Use the same key for events that must stay in order.'],
    ['Why send an idempotency key with a payment request?', 'So a retried request is applied only once', 'To encrypt the body', 'To skip authentication', 'To speed up the response', 'The server stores the result per key.'],
    ['What does the CAP theorem say?', 'During a network partition you choose consistency or availability', 'You can have all three if you add replicas', 'Caches are always eventually consistent', 'Partitions never happen in one data center', 'Without a partition you can have both.'],
    ['How does the cache-aside pattern read data?', 'Read the cache; on a miss, read the database and fill the cache', 'The database pushes every change into the cache', 'Writes go only to the cache', 'The cache is read only at startup', 'Set a TTL and invalidate on writes.'],
    ['What does a circuit breaker do?', 'Stops calling a failing dependency for a while, so callers fail fast', 'Retries forever with no delay', 'Restarts the failing service', 'Balances load across regions', 'After a pause it lets a test call through (half-open).'],
    ['What makes a service easy to scale horizontally?', 'No session state in the instance: keep it in a store or a token', 'A bigger server', 'Sticky sessions everywhere', 'A local in-memory cache as the source of truth', 'Any instance can then serve any request.'],
    ['With at-least-once delivery, consumers must be…', 'Idempotent, because a message can arrive twice', 'Single-threaded', 'Faster than producers', 'Stateless', 'Store processed IDs or use upserts.'],
    ['Which status should a rate limiter return?', '429 Too Many Requests', '400 Bad Request', '503 Service Unavailable', '418', 'Add Retry-After so clients know when to retry.'],
    ['What does CORS protect against?', 'A page reading responses from another origin that did not allow it', 'SQL injection', 'Stolen passwords', 'DDoS attacks', 'The browser enforces it, not the server.'],
    ['Why use consistent hashing for a cache cluster?', 'Adding or removing a node moves only a small share of keys', 'It encrypts keys', 'It keeps keys sorted', 'It removes the need for replicas', 'Plain modulo hashing moves almost every key.'],
  ],
  git: [
    ['Which command shows the commits on your branch that are not on main?', 'git log main..HEAD', 'git log HEAD..main', 'git diff main', 'git show main', 'A..B lists commits reachable from B but not from A.'],
    ['What does git switch -c fix/login do?', 'Creates the branch and switches to it', 'Deletes the branch', 'Renames the current branch', 'Fetches the branch', '-c creates the branch first.'],
    ['Which command undoes the last commit but keeps its changes staged?', 'git reset --soft HEAD~1', 'git reset --hard HEAD~1', 'git revert HEAD', 'git checkout HEAD~1', '--soft moves HEAD and keeps the index.'],
    ['What does git stash pop do?', 'Applies the latest stash and removes it', 'Deletes every stash', 'Shows the stash list', 'Creates a new stash', 'pop = apply + drop.'],
    ['You ran git reset --hard by mistake. How do you find the lost commit?', 'git reflog', 'git log --all', 'git fsck --lost-found only', 'It is gone forever', 'The reflog records where HEAD has been.'],
    ['Rebase vs merge?', 'Rebase replays your commits on top and rewrites their hashes; merge adds a merge commit', 'They produce identical history', 'Merge rewrites history', 'Rebase deletes the other branch', 'Do not rebase commits others already pulled.'],
    ['What does git bisect do?', 'Binary-searches history for the commit that introduced a bug', 'Splits a commit in two', 'Shows two branches side by side', 'Removes large files', 'git bisect run can automate it with a test.'],
    ['In a shell, what does $? hold?', 'The exit code of the last command', 'The PID of the shell', 'The number of arguments', 'The last argument', '0 means success.'],
    ['Which redirect sends stdout and stderr to the same file?', '> file 2>&1', '2> file 1>&2', '| tee file', '< file', 'First stdout to the file, then stderr to where stdout points.'],
    ['What does set -e do in a bash script?', 'Exits on the first failing command', 'Prints each command', 'Exports every variable', 'Turns on globbing', 'Use set -x to print commands and set -o pipefail for pipes.'],
    ['Which command shows what listens on port 8080 on macOS?', 'lsof -i :8080', 'ps 8080', 'netstat -p 8080', 'kill -l 8080', 'lsof lists open files, sockets included.'],
    ['What does chmod 600 file allow?', 'The owner reads and writes; nobody else has access', 'Everyone can read', 'The owner can only execute', 'The group can write', '6 = read + write; 0 = nothing.'],
    ['Which signal does Ctrl+C send?', 'SIGINT', 'SIGKILL', 'SIGTERM', 'SIGHUP', 'Exit code 130 = 128 + 2 (SIGINT).'],
    ['Which command shows disk usage per folder, one level deep?', 'du -h -d 1', 'df -h', 'ls -lh', 'stat -h', 'df shows free space per disk.'],
    ['What does curl -I do?', 'Sends a HEAD request and shows the headers', 'Downloads the body', 'Ignores TLS errors', 'Follows redirects', '-k ignores TLS errors; -L follows redirects.'],
    ['What does xargs do?', 'Turns input lines into arguments for another command', 'Counts arguments', 'Runs a command in the background', 'Splits a file in parts', 'find . -name "*.log" | xargs rm'],
  ],
};

function makeRand(seed: number) {
  let x = Math.abs(Math.floor(seed)) % 2147483647 || 1;
  return () => (x = (x * 48271) % 2147483647) / 2147483647;
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Every question, with the right answer first. Tests use this. */
export const QUESTIONS: Question[] = (Object.keys(BANK) as TopicId[]).flatMap((topic) =>
  BANK[topic].map(([q, right, w1, w2, w3, why]) => ({ topic, q, options: [right, w1, w2, w3], answer: 0, why })),
);

/** Finds a topic by id, name or alias ("k8s" → devops). */
export function findTopic(word?: string): TopicId | undefined {
  const w = word?.trim().toLowerCase();
  if (!w) return undefined;
  return TOPICS.find((t) => t.id === w || t.name.toLowerCase() === w || (t.aliases as readonly string[]).includes(w))?.id;
}

/** A shuffled round of `n` questions from one topic (or all), with shuffled options. Deterministic per seed. */
export function quizRound(n: number, topic?: TopicId, seed = Date.now()): Question[] {
  const rand = makeRand(seed);
  const pool = QUESTIONS.filter((q) => !topic || q.topic === topic);
  return shuffle(pool, rand)
    .slice(0, Math.min(n, pool.length))
    .map((q) => {
      const order = shuffle([0, 1, 2, 3], rand);
      return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
    });
}
