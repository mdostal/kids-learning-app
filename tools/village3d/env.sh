#!/usr/bin/env bash
# Source this before any village3d step:  . tools/village3d/env.sh
# It pins every cache and config dir that Blender, Python, pip, Hugging Face, torch and npm would
# otherwise write under $HOME, so nothing lands outside /pantheon (founder rule 11/13).
# Override VILLAGE3D_SCRATCH to move the whole work area.

export VILLAGE3D_SCRATCH="${VILLAGE3D_SCRATCH:-/pantheon/scratch/kids-learning-app/village3d}"
export VILLAGE3D_BLENDER_VERSION="${VILLAGE3D_BLENDER_VERSION:-5.2.6}"
export BLENDER="${BLENDER:-/pantheon/tools/blender/$VILLAGE3D_BLENDER_VERSION/blender}"
export VILLAGE3D_VENV="${VILLAGE3D_VENV:-$VILLAGE3D_SCRATCH/venv}"

_home="$VILLAGE3D_SCRATCH/home"
export BLENDER_USER_RESOURCES="$_home/blender"
export BLENDER_USER_CONFIG="$_home/blender/config"
export BLENDER_USER_SCRIPTS="$_home/blender/scripts"
export BLENDER_USER_DATAFILES="$_home/blender/datafiles"
export BLENDER_USER_EXTENSIONS="$_home/blender/extensions"
export XDG_CACHE_HOME="$_home/cache"
export XDG_CONFIG_HOME="$_home/config"
export XDG_DATA_HOME="$_home/data"
export XDG_STATE_HOME="$_home/state"
export HF_HOME="$_home/hf"
export HF_HUB_DISABLE_TELEMETRY=1
export TORCH_HOME="$_home/torch"
export PIP_CACHE_DIR="$_home/pip"
export UV_CACHE_DIR="$_home/uv"
export UV_PYTHON_INSTALL_DIR="$_home/uv-python"
export MPLCONFIGDIR="$_home/mpl"
export npm_config_cache="$_home/npm"
export PYTHONPYCACHEPREFIX="$_home/pycache"
export TMPDIR=/pantheon/scratch/tmp
export TEMP="$TMPDIR" TMP="$TMPDIR"
# HIP kernels Blender compiles or caches for the RX 7900 (gfx1100).
export HIP_CACHE_DIR="$_home/hip"
export AMD_COMGR_CACHE_DIR="$_home/hip/comgr"
export MESA_SHADER_CACHE_DIR="$_home/cache/mesa"
mkdir -p "$BLENDER_USER_CONFIG" "$BLENDER_USER_SCRIPTS" "$BLENDER_USER_DATAFILES" "$BLENDER_USER_EXTENSIONS" \
  "$XDG_CACHE_HOME" "$XDG_CONFIG_HOME" "$XDG_DATA_HOME" "$XDG_STATE_HOME" "$HF_HOME" "$TORCH_HOME" \
  "$PIP_CACHE_DIR" "$UV_CACHE_DIR" "$MPLCONFIGDIR" "$npm_config_cache" "$PYTHONPYCACHEPREFIX" "$TMPDIR" \
  "$HIP_CACHE_DIR" "$MESA_SHADER_CACHE_DIR"
unset _home

# Shared machine: every heavy step runs niced.
v3d_nice() { nice -n 10 "$@"; }
v3d_blender() { nice -n 10 "$BLENDER" --factory-startup "$@"; }
v3d_python() { nice -n 10 "$VILLAGE3D_VENV/bin/python" "$@"; }
