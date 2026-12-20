#!/bin/bash
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
SCRIPT_DEST="$HOME/Library/Application Support/Blackmagic Design/DaVinci Resolve/Fusion/Scripts/Utility"
CONFIG_DEST="$HOME/Library/Application Support/MLV Bridge"
BUNDLED_APP="$HERE/workflow-plugin/com.muen.mlvbridge/engine/MLV App.app"

if [ "$#" -ge 1 ]; then
    MLV_APP="$1"
elif [ -n "${MLV_APP_BIN:-}" ]; then
    MLV_APP="$MLV_APP_BIN"
elif [ -d "$BUNDLED_APP" ]; then
    MLV_APP="$BUNDLED_APP"
elif [ -d "/Applications/MLV App.app" ]; then
    MLV_APP="/Applications/MLV App.app"
else
    echo "MLV App was not found."
    echo "Usage: $0 \"/path/to/MLV App.app\""
    exit 1
fi

if [ "$MLV_APP" = "$BUNDLED_APP" ]; then
    echo "Using the bundled MLV App helper — no separate MLV App install is needed."
fi

mkdir -p "$SCRIPT_DEST" "$CONFIG_DEST"
cp "$HERE/MLV Bridge.py" "$SCRIPT_DEST/MLV Bridge.py"

python3 - "$MLV_APP" "$CONFIG_DEST/config.json" <<'PY'
import json
import os
import sys

app_path = os.path.abspath(os.path.expanduser(sys.argv[1]))
try:
    with open(sys.argv[2], "r", encoding="utf-8") as handle:
        config = json.load(handle)
except (OSError, ValueError):
    config = {}
config["mlv_app"] = app_path
with open(sys.argv[2], "w", encoding="utf-8") as handle:
    json.dump(config, handle, indent=2)
    handle.write("\n")
print("Converter:", app_path)
PY

echo "Installed: $SCRIPT_DEST/MLV Bridge.py"

PLUGIN_SRC="$HERE/workflow-plugin/com.muen.mlvbridge"
PLUGIN_DEST="/Library/Application Support/Blackmagic Design/DaVinci Resolve/Workflow Integration Plugins"
if [ -d "$PLUGIN_SRC" ]; then
    TMP_ROOT="$(mktemp -d /tmp/mlvbridge-install.XXXXXX)"
    trap 'rm -rf "$TMP_ROOT"' EXIT
    /usr/bin/ditto "$PLUGIN_SRC" "$TMP_ROOT/com.muen.mlvbridge"
    chmod -R a+rX "$TMP_ROOT"
    ADMIN_SCRIPT="$TMP_ROOT/install-panel.sh"
    cat > "$ADMIN_SCRIPT" <<EOF
#!/bin/bash
set -e
/bin/mkdir -p "$PLUGIN_DEST"
/bin/rm -rf "$PLUGIN_DEST/com.muen.mlvbridge"
/usr/bin/ditto "$TMP_ROOT/com.muen.mlvbridge" "$PLUGIN_DEST/com.muen.mlvbridge"
/bin/chmod -R a+rX "$PLUGIN_DEST/com.muen.mlvbridge"
EOF
    chmod 755 "$ADMIN_SCRIPT"
    echo
    echo "Installing the Workflow Integration panel (macOS will ask for an administrator approval once)…"
    if osascript -e "do shell script \"/bin/bash '$ADMIN_SCRIPT'\" with administrator privileges"; then
        echo "Installed Workflow Integration panel: com.muen.mlvbridge"
        echo "Restart DaVinci Resolve, then open Workspace > Workflow Integrations > MLV Bridge."
    else
        echo "Panel not installed (administrator approval was declined)."
        echo "The Scripts-menu version is still installed: Workspace > Scripts > MLV Bridge."
    fi
fi
