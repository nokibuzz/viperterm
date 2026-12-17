# ViperTerm shell assist (zsh): suggestions as you type, syntax colors, typo fixes and better completion.
# Loaded after your own .zshrc, in ViperTerm's terminals only. Anything you already set up wins: a plugin you
# load yourself is not loaded twice, and a zstyle or key you set is not changed. Turn parts off in
# Guide → Shell assist, or "shellAssist" in settings. Your rc files are never edited.
[[ -o interactive ]] || return 0
[[ -n "$__vt_assist_loaded" ]] && return 0
__vt_assist_loaded=1

() {
  local here="${1:A:h}" on=",${VIPERTERM_ASSIST},"
  local -a loaded

  # Completion: menu you can move in, case-insensitive and partial-word matches, grouped and colored.
  if [[ $on == *,completion,* ]]; then
    if (( ! $+functions[compdef] )); then
      local cache="${XDG_CACHE_HOME:-$HOME/.cache}/viperterm"
      [[ -d $cache ]] || command mkdir -p "$cache" 2>/dev/null
      autoload -Uz compinit && compinit -i -d "$cache/zcompdump-$ZSH_VERSION"
    fi
    zmodload -i zsh/complist 2>/dev/null
    [[ -n "$(zstyle -L ':completion:*' menu)" ]] || zstyle ':completion:*' menu select
    [[ -n "$(zstyle -L ':completion:*' matcher-list)" ]] || zstyle ':completion:*' matcher-list 'm:{a-zA-Z}={A-Za-z}' 'r:|[._-]=* r:|=*' 'l:|=* r:|=*'
    [[ -n "$(zstyle -L ':completion:*' list-colors)" ]] || zstyle ':completion:*' list-colors "${(s.:.)LS_COLORS}"
    [[ -n "$(zstyle -L ':completion:*' group-name)" ]] || zstyle ':completion:*' group-name ''
    [[ -n "$(zstyle -L ':completion:*:descriptions' format)" ]] || zstyle ':completion:*:descriptions' format '%F{8}-- %d --%f'
    # Up and Down search the history for what you already typed.
    autoload -Uz up-line-or-beginning-search down-line-or-beginning-search
    zle -N up-line-or-beginning-search
    zle -N down-line-or-beginning-search
    local key
    for key in '^[[A' '^[OA'; do [[ "$(bindkey -- $key)" == *' up-line-or-history' ]] && bindkey -- $key up-line-or-beginning-search; done
    for key in '^[[B' '^[OB'; do [[ "$(bindkey -- $key)" == *' down-line-or-history' ]] && bindkey -- $key down-line-or-beginning-search; done
    loaded+=(completion)
  fi

  # Tools you installed (brew install fzf zoxide): Ctrl+R fuzzy history, Ctrl+T files, `z` jumps to folders.
  if [[ $on == *,tools,* ]]; then
    if (( $+commands[fzf] && ! $+functions[fzf-history-widget] )); then
      local fz; fz="$(command fzf --zsh 2>/dev/null)" && [[ -n $fz ]] && eval "$fz" && loaded+=(fzf)
    fi
    if (( $+commands[zoxide] && ! $+functions[__zoxide_z] )); then
      eval "$(command zoxide init zsh)" && loaded+=(zoxide)
    fi
  fi

  # Suggestions as you type, from your history and completion: → or End accepts, Option+→ one word.
  if [[ $on == *,autosuggest,* ]]; then
    if (( ! $+functions[_zsh_autosuggest_start] )); then
      (( ${+ZSH_AUTOSUGGEST_STRATEGY} )) || typeset -ga ZSH_AUTOSUGGEST_STRATEGY=(history completion)
      (( ${+ZSH_AUTOSUGGEST_HIGHLIGHT_STYLE} )) || typeset -g ZSH_AUTOSUGGEST_HIGHLIGHT_STYLE='fg=8'
      (( ${+ZSH_AUTOSUGGEST_BUFFER_MAX_SIZE} )) || typeset -g ZSH_AUTOSUGGEST_BUFFER_MAX_SIZE=200
      builtin source "$here/plugins/zsh-autosuggestions/zsh-autosuggestions.zsh" && loaded+=(autosuggest)
    else
      loaded+=(autosuggest:yours)
    fi
  fi

  # Typos: "gti status" asks "correct gti to git?", and an unknown command names the closest ones.
  if [[ $on == *,autocorrect,* ]]; then
    if [[ ! -o correct ]]; then
      setopt correct
      [[ $SPROMPT == "zsh: correct '%R' to '%r' [nyae]? " ]] && SPROMPT=$'zsh: correct \e[31m%R\e[0m to \e[32m%r\e[0m? [y]es [n]o [a]bort [e]dit '
    fi
    if (( ! $+functions[command_not_found_handler] )); then
      command_not_found_handler() {
        builtin print -u2 -r -- "zsh: command not found: $1"
        if (( ${#1} >= 3 )); then
          setopt localoptions extendedglob
          local -a near
          near=(${(u)${(M)${(k)commands}:#(#a1)${(b)1}}} ${(M)${(k)aliases}:#(#a1)${(b)1}} ${(M)${(k)functions}:#(#a1)${(b)1}})
          near=(${near:#_*})
          (( $#near )) && builtin print -u2 -r -- "  did you mean: ${(j:, :)${(@u)near[1,5]}}"
        fi
        return 127
      }
    fi
    loaded+=(autocorrect)
  fi

  # Syntax colors while you type (unknown commands red, strings yellow). Loaded last, as it must be.
  if [[ $on == *,highlight,* ]]; then
    if (( ! ${+ZSH_HIGHLIGHT_VERSION} )); then
      (( ${+ZSH_HIGHLIGHT_HIGHLIGHTERS} )) || typeset -ga ZSH_HIGHLIGHT_HIGHLIGHTERS=(main brackets)
      builtin source "$here/plugins/zsh-syntax-highlighting/zsh-syntax-highlighting.zsh" && loaded+=(highlight)
    else
      loaded+=(highlight:yours)
    fi
  fi
  typeset -g VIPERTERM_ASSIST_LOADED="${(j:,:)loaded}"
} "${(%):-%x}"
