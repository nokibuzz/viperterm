# ViperTerm shell assist (bash): better completion, history search on Up/Down and typo fixes.
# Loaded after your own profile, in ViperTerm's terminals only; your files are never edited. bash has no
# suggestions as you type: Up and Down search the history for what you typed instead.
case $- in *i*) ;; *) return 0 ;; esac
[ -n "$__vt_assist_loaded" ] && return 0
__vt_assist_loaded=1
__vt_on=",${VIPERTERM_ASSIST},"
__vt_loaded=""

case $__vt_on in *,completion,*)
  bind 'set completion-ignore-case on' 2>/dev/null
  bind 'set show-all-if-ambiguous on' 2>/dev/null
  bind 'set colored-stats on' 2>/dev/null
  bind 'set visible-stats on' 2>/dev/null
  bind 'set mark-symlinked-directories on' 2>/dev/null
  bind 'set menu-complete-display-prefix on' 2>/dev/null
  bind '"\e[A": history-search-backward' 2>/dev/null
  bind '"\eOA": history-search-backward' 2>/dev/null
  bind '"\e[B": history-search-forward' 2>/dev/null
  bind '"\eOB": history-search-forward' 2>/dev/null
  # bash-completion from Homebrew, if installed and not loaded (needs bash 4.2 or newer).
  if [ "${BASH_VERSINFO[0]:-3}" -ge 4 ] && ! declare -F _completion_loader >/dev/null 2>&1; then
    for __vt_f in /opt/homebrew/etc/profile.d/bash_completion.sh /usr/local/etc/profile.d/bash_completion.sh; do
      [ -r "$__vt_f" ] && . "$__vt_f" && break
    done
    unset __vt_f
  fi
  __vt_loaded="$__vt_loaded,completion"
;; esac

case $__vt_on in *,tools,*)
  if command -v fzf >/dev/null 2>&1 && ! declare -F __fzf_history__ >/dev/null 2>&1; then
    __vt_fz="$(command fzf --bash 2>/dev/null)" && [ -n "$__vt_fz" ] && eval "$__vt_fz" && __vt_loaded="$__vt_loaded,fzf"
    unset __vt_fz
  fi
  if command -v zoxide >/dev/null 2>&1 && ! declare -F __zoxide_z >/dev/null 2>&1; then
    eval "$(command zoxide init bash)" && __vt_loaded="$__vt_loaded,zoxide"
  fi
;; esac

case $__vt_on in *,autocorrect,*)
  shopt -s cdspell 2>/dev/null
  shopt -s dirspell 2>/dev/null
  shopt -s autocd 2>/dev/null
  if ! declare -F command_not_found_handle >/dev/null 2>&1; then
    command_not_found_handle() {
      printf 'bash: %s: command not found\n' "$1" >&2
      if [ ${#1} -ge 3 ]; then
        local near
        near=$( { compgen -c; compgen -a; } 2>/dev/null | LC_ALL=C sort -u | awk -v w="$1" '
          function osa(a, b,   i, j, n, m, c, d, x, y) {
            n = length(a); m = length(b)
            for (i = 0; i <= n; i++) d[i, 0] = i
            for (j = 0; j <= m; j++) d[0, j] = j
            for (i = 1; i <= n; i++) for (j = 1; j <= m; j++) {
              c = (substr(a, i, 1) == substr(b, j, 1)) ? 0 : 1
              x = d[i-1, j] + 1; y = d[i, j-1] + 1; if (y < x) x = y
              y = d[i-1, j-1] + c; if (y < x) x = y
              if (i > 1 && j > 1 && substr(a, i, 1) == substr(b, j-1, 1) && substr(a, i-1, 1) == substr(b, j, 1)) { y = d[i-2, j-2] + 1; if (y < x) x = y }
              d[i, j] = x
            }
            return d[n, m]
          }
          $0 !~ /^_/ && length($0) >= length(w) - 1 && length($0) <= length(w) + 1 && osa($0, w) <= 1 { print; if (++k == 5) exit }' | paste -sd, - | sed 's/,/, /g')
        [ -n "$near" ] && printf '  did you mean: %s\n' "$near" >&2
      fi
      return 127
    }
  fi
  __vt_loaded="$__vt_loaded,autocorrect"
;; esac

VIPERTERM_ASSIST_LOADED="${__vt_loaded#,}"
unset __vt_on __vt_loaded
