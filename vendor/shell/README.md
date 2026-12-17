# Vendored shell plugins

Unchanged copies of two open-source zsh plugins. ViperTerm loads them in its own terminals only, when you
have not loaded them yourself (see `src/main/shell.ts`). Your rc files are never changed.

| Plugin | Version | License | Source (sha256 of the release tarball) |
|---|---|---|---|
| zsh-autosuggestions | v0.7.1 | MIT (`zsh-autosuggestions/LICENSE`) | https://github.com/zsh-users/zsh-autosuggestions/archive/refs/tags/v0.7.1.tar.gz (`0df7affff21cd87ed298e6a3970ed08a1dd66a6efa676454ee5b091ad503badf`) |
| zsh-syntax-highlighting | 0.8.0 (main and brackets highlighters) | BSD-3-Clause (`zsh-syntax-highlighting/COPYING.md`) | https://github.com/zsh-users/zsh-syntax-highlighting/archive/refs/tags/0.8.0.tar.gz (`5981c19ebaab027e356fe1ee5284f7a021b89d4405cc53dc84b476c3aee9cc32`) |
