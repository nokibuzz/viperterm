import type { TabIconId } from './tabs.js';

/** What kind of project a folder holds, from its file names and package.json. The clearest answer comes first. */
export function projectKind(files: string[], packageJson?: string): TabIconId | undefined {
  const has = (...names: string[]) => names.some((n) => files.includes(n));
  const ends = (...ext: string[]) => files.some((f) => ext.some((e) => f.endsWith(e)));
  const deps = dependencies(packageJson);
  if (deps.has('next')) return 'nextjs';
  if (deps.has('@angular/core')) return 'angular';
  if (deps.has('vue') || deps.has('nuxt')) return 'vue';
  if (deps.has('svelte')) return 'svelte';
  if (deps.has('react') || deps.has('react-native')) return 'react';
  if (has('pubspec.yaml')) return 'flutter';
  if (has('pom.xml', 'build.gradle', 'build.gradle.kts', 'settings.gradle', 'settings.gradle.kts')) return 'java';
  if (has('Cargo.toml')) return 'rust';
  if (has('go.mod')) return 'go';
  if (has('pyproject.toml', 'requirements.txt', 'setup.py', 'Pipfile')) return 'python';
  if (has('Gemfile')) return 'ruby';
  if (has('composer.json')) return 'php';
  if (has('Package.swift') || ends('.xcodeproj', '.xcworkspace')) return 'swift';
  if (ends('.csproj', '.fsproj', '.sln', '.slnx')) return 'dotnet';
  if (has('deno.json', 'deno.jsonc')) return 'deno';
  if (has('package.json')) return has('tsconfig.json') || deps.has('typescript') ? 'typescript' : 'node';
  if (ends('.tf')) return 'terraform';
  if (has('Dockerfile', 'docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'compose.yaml')) return 'docker';
  return undefined;
}

function dependencies(packageJson?: string): Set<string> {
  try {
    const p = JSON.parse(packageJson ?? '{}') as Record<string, unknown> | null;
    return new Set(['dependencies', 'devDependencies', 'peerDependencies'].flatMap((k) => Object.keys((p?.[k] as object | undefined) ?? {})));
  } catch {
    return new Set();
  }
}
