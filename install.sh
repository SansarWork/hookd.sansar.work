#!/bin/sh
# Install hookd from GitHub releases.
#
# Usage:
#   curl -fsSL <install-script-url> | sh
#   curl -fsSL <install-script-url> | sh -s -- --version 0.0.1
#
# Environment:
#   HOOKD_VERSION      Release version to install (default: latest)
#   HOOKD_INSTALL_DIR  Directory for the hookd binary (default: $HOME/.local/bin)
#
# Supported: Linux x64/arm64 (glibc or musl), macOS 15+ arm64 (Apple silicon).
# On Windows use install.ps1 in PowerShell instead.

set -eu

REPO="${HOOKD_REPO:-SansarWork/hookd}"
VERSION="${HOOKD_VERSION:-}"
INSTALL_DIR="${HOOKD_INSTALL_DIR:-}"

say() {
    printf '%s\n' "$*"
}

die() {
    printf 'hookd-install: error: %s\n' "$*" >&2
    exit 1
}

usage() {
    cat <<'EOF'
hookd installer

Usage:
  curl -fsSL <install-script-url> | sh
  curl -fsSL <install-script-url> | sh -s -- [OPTIONS]

Options:
  --version VERSION  Install a specific release (for example 0.0.1)
  --dir DIR          Install directory (default: ~/.local/bin)
  -h, --help         Show this help

Environment:
  HOOKD_VERSION      Same as --version
  HOOKD_INSTALL_DIR  Same as --dir

Platforms: Linux x64/arm64 (glibc and musl), macOS 15+ arm64 (Apple silicon).
On Windows use install.ps1 in PowerShell.
EOF
}

while [ "$#" -gt 0 ]; do
    case "$1" in
        --version)
            [ "$#" -ge 2 ] || die "--version requires a value"
            VERSION="$2"
            shift 2
            ;;
        --version=*)
            VERSION="${1#*=}"
            shift
            ;;
        --dir|--install-dir|--bin-dir)
            [ "$#" -ge 2 ] || die "$1 requires a directory"
            INSTALL_DIR="$2"
            shift 2
            ;;
        --dir=*|--install-dir=*|--bin-dir=*)
            INSTALL_DIR="${1#*=}"
            shift
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            die "unknown option '$1' (try --help)"
            ;;
    esac
done

if [ -z "$INSTALL_DIR" ]; then
    home="${HOME:-}"
    if [ -z "$home" ] || [ "$home" = "/" ]; then
        uid="$(id -u 2>/dev/null || true)"
        if [ -n "$uid" ]; then
            if command -v getent >/dev/null 2>&1; then
                home="$(getent passwd "$uid" 2>/dev/null | awk -F: 'NR == 1 { print $6 }')" || home=""
            fi
            if { [ -z "$home" ] || [ "$home" = "/" ]; } && [ -r /etc/passwd ]; then
                home="$(awk -F: -v u="$uid" '$3 == u { print $6; exit }' /etc/passwd 2>/dev/null || true)"
            fi
        fi
    fi
    if [ -z "$home" ] || [ "$home" = "/" ]; then
        home="$(printf '%s' ~ 2>/dev/null || true)"
        if [ "$home" = "~" ]; then home=""; fi
    fi
    if [ -z "$home" ] || [ "$home" = "/" ]; then
        die "cannot determine a home directory; pass --dir DIR"
    fi
    INSTALL_DIR="${home%/}/.local/bin"
fi
while [ "${INSTALL_DIR%/}" != "$INSTALL_DIR" ] && [ "$INSTALL_DIR" != "/" ]; do
    INSTALL_DIR="${INSTALL_DIR%/}"
done

if [ -n "$VERSION" ]; then
    VERSION="${VERSION#v}"
    version_lower="$(printf '%s' "$VERSION" | tr 'A-Z' 'a-z')"
    if [ "$version_lower" = "latest" ]; then
        VERSION=""
    else
        case "$VERSION" in
            ''|*[!0-9A-Za-z._-]*) die "invalid version '$VERSION'" ;;
        esac
    fi
fi

if [ -n "$VERSION" ]; then
    RELEASE_URL="https://github.com/${REPO}/releases/download/v${VERSION}"
else
    RELEASE_URL="https://github.com/${REPO}/releases/latest/download"
fi

OS="$(uname -s 2>/dev/null || printf 'unknown')"
ARCH="$(uname -m 2>/dev/null || printf 'unknown')"

case "$OS" in
    Linux) os="linux" ;;
    Darwin) os="macos" ;;
    MINGW*|MSYS*|CYGWIN*)
        die "this installer is for Linux and macOS; on Windows run install.ps1 in PowerShell"
        ;;
    *)
        die "unsupported operating system '$OS'; this installer supports Linux and macOS (on Windows use install.ps1)"
        ;;
esac

case "$ARCH" in
    x86_64|amd64) arch="x64" ;;
    arm64|aarch64) arch="arm64" ;;
    *)
        die "unsupported CPU architecture '$ARCH' (supported: x86_64/amd64 and arm64/aarch64)"
        ;;
esac

if [ "$os" = "macos" ] && [ "$arch" = "x64" ]; then
    # Apple Silicon can report x86_64 under Rosetta 2.
    translated="$(sysctl -n sysctl.proc_translated 2>/dev/null || printf '0')"
    if [ "$translated" = "1" ]; then
        arch="arm64"
    fi
fi

case "$os:$arch" in
    linux:x64|linux:arm64)
        if [ -n "${HOOKD_LIBC:-}" ]; then
            libc="$HOOKD_LIBC"
        else
            libc="glibc"
            for loader in /lib/ld-musl-*.so.1; do
                if [ -e "$loader" ]; then
                    libc="musl"
                    break
                fi
            done
            if [ "$libc" = "glibc" ] && (ldd --version 2>&1 || true) | head -n 1 | grep -qi musl; then
                libc="musl"
            fi
        fi
        case "$libc" in
            musl) asset="hookd-linux-${arch}-musl" ;;
            glibc|gnu)
                if [ "$libc" = "gnu" ]; then libc="glibc"; fi
                asset="hookd-linux-${arch}"
                ;;
            *) die "unsupported Linux libc '$libc' (use glibc or musl)" ;;
        esac
        platform="Linux ${arch} (${libc})"
        ;;
    macos:arm64)
        asset="hookd-macos-arm64"
        platform="macOS arm64"
        ;;
    macos:x64)
        die "no prebuilt hookd for Intel macOS; build from source with 'blood build hookd.main --target macos-x64 --release --opt z --strip-blame -o hookd-macos-x64'"
        ;;
    *)
        die "no prebuilt hookd for $OS $ARCH"
        ;;
esac

if command -v curl >/dev/null 2>&1; then
    fetch() {
        curl -fsSL --retry 3 --retry-delay 1 -o "$2" "$1"
    }
elif command -v wget >/dev/null 2>&1; then
    fetch() {
        wget -q -O "$2" "$1"
    }
else
    die "curl or wget is required to download hookd"
fi

if ! mkdir -p "$INSTALL_DIR" 2>/dev/null; then
    die "cannot create install directory '$INSTALL_DIR' (check permissions or pass --dir DIR)"
fi
if [ ! -w "$INSTALL_DIR" ]; then
    die "install directory '$INSTALL_DIR' is not writable (check permissions or pass --dir DIR)"
fi

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/hookd-install.XXXXXX")" || die "cannot create a temporary directory"
cleanup() {
    rm -rf "$TMP_DIR"
}
trap cleanup 0
trap 'exit 129' 1
trap 'exit 130' 2
trap 'exit 143' 15

ASSET_PATH="$TMP_DIR/$asset"
SUMS_PATH="$TMP_DIR/$asset.sha256"

say "Downloading hookd (${VERSION:-latest}) for ${platform}..."
fetch "${RELEASE_URL}/${asset}.sha256" "$SUMS_PATH" || die "could not download ${RELEASE_URL}/${asset}.sha256"
fetch "${RELEASE_URL}/${asset}" "$ASSET_PATH" || die "could not download ${RELEASE_URL}/${asset}"

EXPECTED="$(awk 'NR == 1 { print $1 }' "$SUMS_PATH" | tr 'A-F' 'a-f')"
case "$EXPECTED" in
    *[!0-9a-f]*|'') die "invalid checksum file for $asset" ;;
esac
if [ "${#EXPECTED}" -ne 64 ]; then
    die "invalid checksum file for $asset (expected 64 hex characters)"
fi

if command -v sha256sum >/dev/null 2>&1; then
    ACTUAL="$(sha256sum "$ASSET_PATH" | awk '{ print $1 }')"
elif command -v shasum >/dev/null 2>&1; then
    ACTUAL="$(shasum -a 256 "$ASSET_PATH" | awk '{ print $1 }')"
elif command -v openssl >/dev/null 2>&1; then
    ACTUAL="$(openssl dgst -sha256 "$ASSET_PATH" | awk '{ print $NF }')"
else
    die "need sha256sum, shasum, or openssl to verify the download"
fi
ACTUAL="$(printf '%s' "$ACTUAL" | tr 'A-F' 'a-f')"

if [ "$ACTUAL" != "$EXPECTED" ]; then
    die "checksum mismatch for $asset (expected $EXPECTED, got $ACTUAL)"
fi

TARGET="$INSTALL_DIR/hookd"
STAGING="$INSTALL_DIR/.hookd.$$.tmp"
if ! cp "$ASSET_PATH" "$STAGING"; then
    rm -f "$STAGING"
    die "could not write to '$INSTALL_DIR'"
fi
if ! chmod 0755 "$STAGING" || ! mv -f "$STAGING" "$TARGET"; then
    rm -f "$STAGING"
    die "could not install hookd to '$TARGET'"
fi

say "Installed hookd to $TARGET"
if version_output="$("$TARGET" --version 2>/dev/null)"; then
    say "$version_output"
fi

case ":${PATH}:" in
    *":${INSTALL_DIR}:"*) ;;
    *)
        say ""
        say "Note: $INSTALL_DIR is not on your PATH yet. Add it to your shell profile:"
        say "  export PATH=\"$INSTALL_DIR:\$PATH\""
        ;;
esac

say ""
say "Next: hookd init"
